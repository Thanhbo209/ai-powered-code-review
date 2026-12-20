import { afterEach, expect, test, vi } from "vitest";
import { setupPR } from "./pr-fixture";
import { prisma } from "../lib/prisma";
import { dispatch, reviewQueue, reviewWorker } from "../worker/queue";
import { runReview } from "../worker/reviews";

vi.mock("server-only", () => ({}));
afterEach(() => {
  vi.unstubAllEnvs();
});

test("a durable review can be dispatched after a restart and claimed only once", async () => {
  vi.stubEnv("GITHUB_WEBHOOK_SECRET", "test");
  const { send, repo, scope, cleanup } = await setupPR();
  const queue = reviewQueue(scope);
  try {
    await send("once");
    const { id } = await prisma.review.findFirstOrThrow({
      where: { repositoryId: repo.id },
    });
    await Promise.all([dispatch(queue, id), dispatch(queue, id)]);
    expect(await queue.getWaitingCount()).toBe(1);
    const check = vi.fn(async () => true);
    const worker = reviewWorker(scope, check);
    try {
      await vi.waitFor(
        async () =>
          expect(
            await prisma.review.findUnique({ where: { id } }),
          ).toMatchObject({
            jobStatus: "COMPLETED",
            status: "PENDING",
            jobAttempts: 1,
          }),
        { timeout: 5000 },
      );
      await runReview(id, check);
      expect(check).toHaveBeenCalledTimes(1);
    } finally {
      await worker.close();
    }
  } finally {
    await queue.close();
    await cleanup();
  }
}, 12000);
