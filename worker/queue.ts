import { Queue, Worker } from "bullmq";
import { env } from "../lib/env";
import { prisma } from "../lib/prisma";
import { runReview, leaseMs, maxAttempts } from "./reviews";

const connection = { url: env.REDIS_URL };
export function reviewQueue(name = "pr-detection") {
  return new Queue<{ reviewId: string }>(name, {
    connection,
    defaultJobOptions: {
      attempts: maxAttempts,
      backoff: { type: "exponential", delay: 1000 },
      // Durable outcomes live in Postgres. Free the ID for future force-pushes.
      removeOnComplete: true,
      removeOnFail: true,
    },
  });
}
export function reviewWorker(
  name = "pr-detection",
  check?: Parameters<typeof runReview>[1],
) {
  return new Worker<{ reviewId: string }>(
    name,
    (job) => runReview(job.data.reviewId, check),
    { connection, concurrency: process.env.REVIEW_AI === "local" ? 1 : 4 },
  );
}

export async function dispatch(
  queue: ReturnType<typeof reviewQueue>,
  onlyId?: string,
) {
  // Retry unclaimed jobs if Redis lost the write or a worker disappeared.
  const due = await prisma.review.findMany({
    where: {
      id: onlyId,
      status: "PENDING",
      jobStatus: { in: ["QUEUED", "RUNNING"] },
      dispatchAt: { lte: new Date() },
    },
    orderBy: { dispatchAt: "asc" },
    take: 100,
    select: { id: true, dispatchAt: true, jobStatus: true },
  });
  for (const row of due) {
    await queue.add("detect", { reviewId: row.id }, { jobId: row.id });
    if (row.jobStatus === "QUEUED")
      await prisma.review.updateMany({
        where: { id: row.id, jobStatus: "QUEUED", dispatchAt: row.dispatchAt },
        data: { dispatchAt: new Date(Date.now() + leaseMs) },
      });
  }
}
