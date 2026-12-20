import "server-only";
import { prisma } from "../prisma";
import { env } from "../env";
import { fingerprint } from "./review-body";
import { isCurrentPull, type ReviewTarget } from "./client";
import type { analyze } from "../review-engine/chunks";
import type { BugFinding } from "../review-engine/finding-schema";
import type { ChangeSummary } from "../review-engine/summary";
type Coverage = ReturnType<typeof analyze>["coverage"];

export type ReviewCheck = (
  target: ReviewTarget,
  signal: AbortSignal,
  renew?: () => Promise<void>,
) => Promise<
  | boolean
  | Coverage
  | { coverage: Coverage; changeSummary: ChangeSummary }
  | {
      coverage: Coverage;
      changeSummary?: ChangeSummary;
      findings: BugFinding[];
      model: string;
      summary: string;
    }
>;

// Check the GitHub state AND the local lease again after network I/O.
// A publisher must pin its GitHub commit_id to the supplied headSha.
export async function withCurrentHead(
  id: string,
  stage:
    | { jobLease: string; leaseMs?: number }
    | { publish: (target: ReviewTarget) => Promise<void> },
  check: ReviewCheck = isCurrentPull,
  timeoutMs: number | null = 20000,
) {
  const owned =
    "publish" in stage
      ? { id, status: "PROCESSING" as const, jobStatus: "COMPLETED" as const }
      : {
          id,
          status: "PENDING" as const,
          jobStatus: "RUNNING" as const,
          jobLease: stage.jobLease,
        };
  const row = await prisma.review.findFirst({
    where: owned,
    include: {
      pullRequest: true,
      repository: { include: { installation: true } },
    },
  });
  if (!row) return false;
  const repo = row.repository;
  const eligible = {
    ...owned,
    pullRequest: {
      state: "OPEN" as const,
      headSha: row.headSha,
      baseSha: row.pullRequest.baseSha,
    },
    repository: {
      accessible: true,
      reviewEnabled: true,
      configurationRevision: row.configurationRevision,
      installationId: repo.installationId,
      installation: { active: true },
    },
  };
  const target = {
    externalId: repo.installation.externalId,
    fullName: repo.fullName,
    repositoryId: repo.githubRepositoryId,
    pullRequestId: row.pullRequest.githubPullRequestId,
    number: row.pullRequest.number,
    headSha: row.headSha,
    baseSha: row.pullRequest.baseSha,
  };
  const canRun = () =>
    prisma.review.findFirst({ where: eligible, select: { id: true } });
  if (await canRun()) {
    const signal =
      timeoutMs === null
        ? new AbortController().signal
        : AbortSignal.timeout(timeoutMs);
    const renew = async () => {
      if (!("jobLease" in stage) || !stage.leaseMs) return;
      const renewed = await prisma.review.updateMany({
        where: eligible,
        data: { dispatchAt: new Date(Date.now() + stage.leaseMs) },
      });
      if (!renewed.count) throw Error("Review no longer eligible");
    };
    const current = await Promise.race([
      check(target, signal, renew),
      new Promise<never>((_, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        }),
      ),
    ]);
    if (current && (await canRun())) {
      if ("publish" in stage) await stage.publish(target);
      else {
        const report =
          typeof current === "object" && "findings" in current ? current : null;
        const changeSummary =
          typeof current === "object" && "changeSummary" in current
            ? current.changeSummary
            : undefined;
        const diffCoverage =
          typeof current === "object"
            ? "coverage" in current
              ? current.coverage
              : current
            : undefined;
        return prisma.$transaction(async (tx) => {
          const done = await tx.review.updateMany({
            where: eligible,
            data: {
              jobStatus: "COMPLETED",
              jobLease: null,
              errorMessage: null,
              diffCoverage,
              changeSummary,
              ...(report && {
                status: "COMPLETED" as const,
                completedAt: new Date(),
                summary: report.summary,
                model: report.model,
                ...(env.GITHUB_PUBLISH_REVIEWS &&
                  !row.githubReviewId &&
                  report.findings.length > 0 && {
                    publishStatus: "PENDING" as const,
                    publishAfter: new Date(),
                  }),
              }),
            },
          });
          if (!done.count) return false;
          if (report) {
            const previous = await tx.finding.findMany({
              where: { reviewId: id },
              select: { fingerprint: true, githubCommentId: true },
            });
            const links = new Map(
              previous.map((f) => [f.fingerprint, f.githubCommentId]),
            );
            await tx.finding.deleteMany({ where: { reviewId: id } });
            if (report.findings.length)
              await tx.finding.createMany({
                data: report.findings.map(({ path, explanation, ...f }) => {
                  const fp = fingerprint({
                    ...f,
                    filePath: path,
                    description: explanation,
                  });
                  return {
                    ...f,
                    filePath: path,
                    description: explanation,
                    fingerprint: fp,
                    githubCommentId: links.get(fp),
                    reviewId: id,
                  };
                }),
              });
          }
          return true;
        });
      }
      return true;
    }
  }
  await prisma.review.updateMany({
    where: owned,
    data: { status: "SUPERSEDED", jobStatus: "SUPERSEDED", jobLease: null },
  });
  return false;
}
