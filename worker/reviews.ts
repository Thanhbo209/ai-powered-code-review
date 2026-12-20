import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma";
import { isCurrentPull } from "../lib/github/client";

export const leaseMs = 60000;

export async function runReview(id: string, check = isCurrentPull) {
  const jobLease = randomUUID();
  const claim = await prisma.review.updateMany({
    where: {
      id,
      status: "PENDING",
      OR: [
        { jobStatus: "QUEUED" },
        { jobStatus: "RUNNING", dispatchAt: { lte: new Date() } },
      ],
    },
    data: {
      jobStatus: "RUNNING",
      jobLease,
      jobAttempts: { increment: 1 },
      dispatchAt: new Date(Date.now() + leaseMs),
    },
  });
  if (!claim.count) return;
  const owned = {
    id,
    jobLease,
    jobStatus: "RUNNING" as const,
    status: "PENDING" as const,
  };
  try {
    const row = await prisma.review.findFirst({
      where: owned,
      include: {
        pullRequest: true,
        repository: { include: { installation: true } },
      },
    });
    if (!row) return;
    const repo = row.repository;
    const eligible = {
      ...owned,
      pullRequest: { state: "OPEN" as const, headSha: row.headSha },
      repository: {
        accessible: true,
        reviewEnabled: true,
        configurationRevision: row.configurationRevision,
        installationId: repo.installationId,
        installation: { active: true },
      },
    };
    const current = await prisma.review.findFirst({
      where: eligible,
      select: { id: true },
    });
    if (
      current &&
      (await check(
        {
          externalId: repo.installation.externalId,
          fullName: repo.fullName,
          repositoryId: repo.githubRepositoryId,
          pullRequestId: row.pullRequest.githubPullRequestId,
          number: row.pullRequest.number,
          headSha: row.headSha,
        },
        AbortSignal.timeout(20000),
      ))
    ) {
      // Only detection is complete. A future model worker still has to claim the PENDING review.
      const done = await prisma.review.updateMany({
        where: eligible,
        data: { jobStatus: "COMPLETED", jobLease: null, errorMessage: null },
      });
      if (done.count) return;
    }
    await prisma.review.updateMany({
      where: owned,
      data: { status: "SUPERSEDED", jobStatus: "SUPERSEDED", jobLease: null },
    });
  } catch {
    await prisma.review.updateMany({
      where: owned,
      data: {
        status: "FAILED",
        jobStatus: "FAILED",
        jobLease: null,
        errorMessage: "PR verification failed",
      },
    });
    throw new Error("PR verification failed");
  }
}
