import "server-only";
import { z } from "zod";
import type { Session } from "../auth/session";
import { prisma } from "../prisma";
import { userRepositoryIds } from "../github/client";
import { fetchSnapshot, type Snapshot } from "../github/pull-requests";
import { analyze } from "../review-engine/chunks";
import { parsePatch, type Hunk } from "../review-engine/diff";
import { env } from "../env";
import { summarize, summarySchema } from "../review-engine/summary";
import { elapsed, reviewState } from "../review-engine/status";
import { managers } from "../github/installations";

export function displayDiff(snapshot: Snapshot) {
  const { coverage, chunks } = analyze(snapshot, env.REVIEW_IGNORE_PATHS);
  const reasons = new Map(coverage.skipped.map((s) => [s.path, s.reason]));
  const groups = new Map<
    string,
    { index: number; hunks: Hunk[]; bytes: number }[]
  >();
  chunks.forEach((hunks, i) => {
    const path = hunks[0].path;
    if (!groups.has(path)) groups.set(path, []);
    groups.get(path)!.push({
      index: i + 1,
      hunks,
      bytes: Buffer.byteLength(JSON.stringify(hunks)),
    });
  });
  const files = snapshot.files.map((file) => {
    const {
      filename: path,
      previous_filename: previous,
      status,
      additions,
      deletions,
      sha,
    } = file;
    const reason = reasons.get(path);
    const parts = groups.get(path) ?? [];
    // Deletion-only files have a readable diff but no reviewable anchors.
    if (reason === "no-right-side-changes") {
      const parsed = parsePatch(file);
      if ("hunks" in parsed)
        parts.push({ index: 0, hunks: parsed.hunks, bytes: 0 });
    }
    return { path, previous, status, additions, deletions, sha, reason, parts };
  });
  return { files, coverage };
}

const savedSchema = z.object({
  ai: z
    .object({
      files: z.array(z.object({ path: z.string(), count: z.number() })),
      skipped: z.array(z.object({ path: z.string(), reason: z.string() })),
      redacted: z.number(),
      rejected: z.number(),
    })
    .optional(),
  baseSha: z.string(),
  headSha: z.string(),
  partial: z.boolean(),
  totalFiles: z.number(),
  includedFiles: z.number(),
  unlisted: z.number(),
  chunkCount: z.number(),
  skipped: z.array(z.object({ path: z.string(), reason: z.string() })),
});

export async function reviewDetail(
  viewer: Session,
  id: string,
  includeDiff = true,
) {
  if (!z.uuid().safeParse(id).success) return null;
  const access = {
    accessible: true,
    installation: {
      active: true,
      workspace: { memberships: { some: { userId: viewer.userId } } },
    },
  };
  const row = await prisma.review.findFirst({
    where: { id, repository: access },
    include: {
      findings: { orderBy: [{ filePath: "asc" }, { startLine: "asc" }] },
      pullRequest: true,
      repository: { include: { installation: true } },
    },
  });
  if (!row) return null;
  const { repository: repo, pullRequest: pr } = row;
  const { externalId, workspaceId } = repo.installation;
  const allowed = await userRepositoryIds(viewer, externalId);
  if (!allowed.includes(repo.githubRepositoryId)) return null;
  const saved = savedSchema.safeParse(row.diffCoverage).data;
  const baseSha =
    saved?.baseSha ?? (row.headSha === pr.headSha ? pr.baseSha : null);
  let snapshot: Snapshot | null = null;
  let unavailable =
    "This revision no longer matches GitHub. Only saved details are available.";
  if (baseSha && includeDiff) {
    try {
      snapshot = await fetchSnapshot(
        {
          externalId,
          fullName: repo.fullName,
          repositoryId: repo.githubRepositoryId,
          pullRequestId: pr.githubPullRequestId,
          number: pr.number,
          baseSha,
          headSha: row.headSha,
        },
        AbortSignal.timeout(20000),
        undefined,
        "inspect",
      );
    } catch {
      unavailable = "GitHub could not load this diff. Refresh to retry.";
    }
  }
  const allowedRepo = await prisma.repository.findFirst({
    where: { ...access, id: repo.id, installationId: repo.installationId },
    select: { id: true },
  });
  if (!allowedRepo) return null;
  const membership = await prisma.membership.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: viewer.userId } },
    select: { role: true },
  });
  if (!membership) return null;
  const stored = summarySchema.safeParse(row.changeSummary).data;
  const diff = snapshot ? displayDiff(snapshot) : null;
  const changeSummary =
    stored?.headSha === row.headSha && stored.baseSha === baseSha
      ? stored
      : snapshot && diff
        ? summarize(snapshot, saved ?? diff.coverage)
        : null;
  return {
    workspaceId,
    repeated: !!row.requestedAt,
    changeSummary,
    state: reviewState(row),
    elapsed: elapsed(row),
    canRerun:
      managers.some((r) => r === membership.role) &&
      repo.reviewEnabled &&
      repo.configurationRevision === row.configurationRevision &&
      pr.headSha === row.headSha &&
      pr.state === "OPEN" &&
      ["FAILED", "COMPLETED"].includes(row.status) &&
      !["SENDING", "PENDING", "UNCERTAIN"].includes(row.publishStatus ?? "") &&
      !!snapshot &&
      snapshot.metadata?.State === "open",
    findings: row.findings,
    repo: repo.fullName,
    number: pr.number,
    title: pr.title,
    saved,
    unavailable,
    diff,
    details: {
      ...snapshot?.metadata,
      "Base SHA": baseSha,
      "Head SHA": row.headSha,
      "GitHub repository ID": String(repo.githubRepositoryId),
      "GitHub PR ID": String(pr.githubPullRequestId),
      Visibility: repo.isPrivate ? "Private" : "Public",
      "Default branch": repo.defaultBranch,
      "Review ID": id,
      "Config revision": row.configurationRevision,
      "Review status": row.status,
      Publication: row.publishStatus,
      "Publication attempts": row.publishStatus ? row.publishAttempts : null,
      "Publication error": row.publishError,
      "GitHub review ID": row.githubReviewId,
      "Worker status": row.jobStatus,
      Attempts: row.jobAttempts,
      "Review created": row.createdAt.toISOString(),
      "Review updated": row.updatedAt.toISOString(),
      "Review completed": row.completedAt?.toISOString(),
      Model: row.model,
      Summary: row.summary,
      Error: row.errorMessage,
    },
  };
}
