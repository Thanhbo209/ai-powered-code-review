import { prisma } from "../lib/prisma";
import { env } from "../lib/env";
import {
  githubPublisher,
  AccessRevoked,
  InvalidAnchor,
  ReviewRejected,
  StaleReview,
} from "../lib/github/publish-review";
import { fingerprint, marker } from "../lib/github/review-body";
import type { PublishStatus } from "../lib/generated/prisma/client";

export async function publishNext(factory = githubPublisher, onlyId?: string) {
  if (!env.GITHUB_PUBLISH_REVIEWS) return;
  const row = await prisma.review.findFirst({
    where: {
      id: onlyId,
      status: "COMPLETED",
      jobStatus: "COMPLETED",
      publishStatus: { in: ["PENDING", "SENDING"] },
      publishAfter: { lte: new Date() },
    },
    orderBy: { publishAfter: "asc" },
    include: {
      findings: true,
      pullRequest: true,
      repository: { include: { installation: true } },
    },
  });
  if (!row) return;
  const { id, repository: repo, pullRequest: pr } = row;
  const attempt = row.publishAttempts + 1;
  const claim = await prisma.review.updateMany({
    where: {
      id,
      completedAt: row.completedAt,
      publishStatus: row.publishStatus,
      publishAttempts: row.publishAttempts,
      status: "COMPLETED",
    },
    data: {
      publishAttempts: attempt,
      publishAfter: new Date(Date.now() + 120000),
    },
  });
  if (!claim.count) return;
  const owned = {
    id,
    completedAt: row.completedAt,
    publishAttempts: attempt,
    status: "COMPLETED" as const,
  };
  const eligible = {
    ...owned,
    pullRequest: {
      state: "OPEN" as const,
      headSha: row.headSha,
      baseSha: pr.baseSha,
    },
    repository: {
      accessible: true,
      reviewEnabled: true,
      installationId: repo.installationId,
      configurationRevision: row.configurationRevision,
      installation: { active: true },
    },
  };
  const finish = async (publishStatus: PublishStatus, publishError: string) => {
    const retry = publishStatus === "PENDING" || publishStatus === "SENDING";
    await prisma.review.updateMany({
      where: owned,
      data: {
        publishStatus,
        publishError,
        publishAfter: retry ? new Date(Date.now() + 5000 * attempt) : null,
      },
    });
  };
  let sending = row.publishStatus === "SENDING";
  try {
    const coverage = row.diffCoverage;
    if (
      !coverage ||
      typeof coverage !== "object" ||
      !("baseSha" in coverage) ||
      coverage.baseSha !== pr.baseSha ||
      coverage.headSha !== row.headSha ||
      !row.findings.length ||
      !(await prisma.review.findFirst({
        where: eligible,
        select: { id: true },
      }))
    )
      throw new StaleReview();
    const remote = factory({
      externalId: repo.installation.externalId,
      fullName: repo.fullName,
      repositoryId: repo.githubRepositoryId,
      pullRequestId: pr.githubPullRequestId,
      number: pr.number,
      headSha: row.headSha,
      baseSha: pr.baseSha,
    });
    const unique = new Map(row.findings.map((f) => [fingerprint(f), f]));
    const key = id + "-" + pr.baseSha;
    let existing = await remote.find(key);
    if (existing) sending = true;
    // Never repeat a POST whose outcome is unknown, even if GitHub's list is delayed.
    if (!existing && !sending) {
      const draft = await remote.prepare(
        key,
        [...unique.values()],
        false,
        row.changeSummary,
      );
      const authorize = async () => {
        const lock = await prisma.review.updateMany({
          where: {
            ...eligible,
            publishStatus: sending ? "SENDING" : "PENDING",
          },
          data: { publishStatus: "SENDING" },
        });
        if (!lock.count) throw new StaleReview();
        sending = true;
      };
      let reviewId: string;
      try {
        reviewId = await remote.submit(draft, authorize);
      } catch (error) {
        if (!(error instanceof InvalidAnchor)) throw error;
        // A definitive anchor rejection permits one summary-only fallback.
        const found = await remote.find(key);
        if (found) reviewId = found.id;
        else {
          const summary = await remote.prepare(
            key,
            [...unique.values()],
            true,
            row.changeSummary,
          );
          reviewId = await remote.submit(summary, authorize);
        }
      }
      await prisma.review.updateMany({
        where: owned,
        data: { githubReviewId: reviewId },
      });
      existing = await remote.find(key);
    }
    const receipt = existing;
    if (
      !receipt ||
      [...unique.keys()].some(
        (fp) => !receipt.ids.has(fp) && !receipt.body.includes(marker(fp)),
      )
    )
      throw Error("Awaiting GitHub receipt");
    await prisma.$transaction(async (tx) => {
      const saved = await tx.review.updateMany({
        where: owned,
        data: {
          githubReviewId: receipt.id,
          publishStatus: "PUBLISHED",
          publishAfter: null,
          publishError: null,
        },
      });
      if (!saved.count) return;
      for (const f of row.findings) {
        const fp = fingerprint(f);
        await tx.finding.update({
          where: { id: f.id },
          data: {
            fingerprint: fp,
            githubCommentId: receipt.ids.get(fp) ?? null,
          },
        });
      }
    });
  } catch (err) {
    if (err instanceof StaleReview)
      return finish("STALE", "Revision changed or repository access disabled.");
    if (err instanceof ReviewRejected || err instanceof InvalidAnchor)
      return finish(
        "FAILED",
        "GitHub rejected the review payload (422). Findings remain available here.",
      );
    if (err instanceof AccessRevoked)
      return finish(
        "FAILED",
        "Check GitHub App installation and pull request write permission.",
      );
    if (sending)
      return finish(
        attempt >= 4 ? "UNCERTAIN" : "SENDING",
        "GitHub receipt unconfirmed. Automatic resubmission blocked.",
      );
    return finish(
      attempt >= 4 ? "FAILED" : "PENDING",
      "Cannot prepare GitHub review. Check installation access and availability.",
    );
  }
}
