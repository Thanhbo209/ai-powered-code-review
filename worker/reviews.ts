import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma";
import { inspectDiff } from "./diff";
import { withCurrentHead, type ReviewCheck } from "../lib/github/review-guard";

export const leaseMs = process.env.REVIEW_AI === "local" ? 270000 : 60000;
export const maxAttempts = 3;

export async function runReview(
  id: string,
  check: ReviewCheck = inspectDiff,
  timeoutMs = process.env.REVIEW_AI === "local" ? null : 20000,
) {
  const jobLease = randomUUID();
  const claimed = await prisma.review.updateManyAndReturn({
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
    select: { jobAttempts: true },
  });
  if (!claimed.length) return;
  const attempts = claimed[0].jobAttempts;
  try {
    if (attempts > maxAttempts) throw new Error("Lease expired");
    await withCurrentHead(id, { jobLease, leaseMs }, check, timeoutMs);
  } catch {
    const terminal = attempts >= maxAttempts;
    const updated = await prisma.review.updateMany({
      where: { id, jobLease, jobStatus: "RUNNING", status: "PENDING" },
      data: {
        status: terminal ? "FAILED" : "PENDING",
        jobStatus: terminal ? "FAILED" : "QUEUED",
        jobLease: null,
        dispatchAt: new Date(Date.now() + leaseMs),
        errorMessage:
          process.env.REVIEW_AI === "local"
            ? "PR verification or local review failed"
            : "PR verification failed",
      },
    });
    if (updated.count) throw new Error("PR verification failed");
  }
}
