import "server-only";
import { prisma } from "../prisma";
import { isCurrentPull, type ReviewTarget } from "./client";
import type { analyze } from "../review-engine/chunks";

export type ReviewCheck = (
  target: ReviewTarget,
  signal: AbortSignal,
) => Promise<boolean | ReturnType<typeof analyze>["coverage"]>;

// Check the GitHub state AND the local lease again after network I/O.
// A publisher must pin its GitHub commit_id to the supplied headSha.
export async function withCurrentHead(
  id: string,
  stage:
    { jobLease: string } | { publish: (target: ReviewTarget) => Promise<void> },
  check: ReviewCheck = isCurrentPull,
  timeoutMs = 20000,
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
    const signal = AbortSignal.timeout(timeoutMs);
    const current = await Promise.race([
      check(target, signal),
      new Promise<never>((_, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        }),
      ),
    ]);
    if (current && (await canRun())) {
      if ("publish" in stage) await stage.publish(target);
      else {
        const done = await prisma.review.updateMany({
          where: eligible,
          data: {
            jobStatus: "COMPLETED",
            jobLease: null,
            errorMessage: null,
            ...(typeof current === "object" && { diffCoverage: current }),
          },
        });
        return done.count === 1;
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
