import { afterEach, expect, test, vi } from "vitest";
import { setupPR } from "./pr-fixture";
import { prisma } from "../lib/prisma";
import { dispatch, reviewQueue, reviewWorker } from "../worker/queue";
import { withCurrentHead } from "../lib/github/review-guard";
import { claimPendingReview } from "../lib/dal/reviews";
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

test("BullMQ retries transient failures and a stale GitHub head blocks publication", async () => {
  vi.stubEnv("GITHUB_WEBHOOK_SECRET", "test");
  const { send, repo, scope, cleanup } = await setupPR();
  const queue = reviewQueue(scope);
  const check = vi
    .fn(async () => true)
    .mockRejectedValueOnce(new Error("temporary"));
  const worker = reviewWorker(scope, check);
  try {
    await send("retry");
    const { id } = await prisma.review.findFirstOrThrow({
      where: { repositoryId: repo.id },
    });
    await dispatch(queue, id);
    await vi.waitFor(
      async () =>
        expect(await prisma.review.findUnique({ where: { id } })).toMatchObject(
          { jobStatus: "COMPLETED", jobAttempts: 2 },
        ),
      { timeout: 8000 },
    );
    expect(await claimPendingReview(id)).toBe(true);
    const publish = vi.fn();
    expect(await withCurrentHead(id, { publish }, async () => false)).toBe(
      false,
    );
    expect(publish).not.toHaveBeenCalled();
    expect(await prisma.review.findUnique({ where: { id } })).toMatchObject({
      status: "SUPERSEDED",
    });
  } finally {
    await worker.close();
    await queue.close();
    await cleanup();
  }
}, 15000);

test("a late worker cannot overwrite a newer push", async () => {
  vi.stubEnv("GITHUB_WEBHOOK_SECRET", "test");
  const { send, repo, payload, cleanup } = await setupPR();
  try {
    await send("first");
    const { id } = await prisma.review.findFirstOrThrow({
      where: { repositoryId: repo.id },
    });
    let lostLease: unknown;
    await runReview(id, async (_target, _signal, renew) => {
      if (!renew) throw Error("Missing lease renewal");
      await renew();
      await send("push", {
        ...payload,
        action: "synchronize",
        before: payload.pull_request.head.sha,
        pull_request: {
          ...payload.pull_request,
          head: { sha: "c".repeat(40) },
        },
      });
      lostLease = await renew().catch((error) => error);
      return true;
    });
    expect(lostLease).toEqual(new Error("Review no longer eligible"));
    expect(await prisma.review.findUnique({ where: { id } })).toMatchObject({
      jobStatus: "SUPERSEDED",
    });
    expect(await claimPendingReview(id)).toBe(false);
  } finally {
    await cleanup();
  }
});

test("expired leases recover, timed-out attempts stop after three tries", async () => {
  vi.stubEnv("GITHUB_WEBHOOK_SECRET", "test");
  const { send, repo, cleanup } = await setupPR();
  try {
    await send("expired");
    const { id } = await prisma.review.findFirstOrThrow({
      where: { repositoryId: repo.id },
    });
    await prisma.review.update({
      where: { id },
      data: { jobStatus: "RUNNING", dispatchAt: new Date(0) },
    });
    for (let i = 0; i < 3; i++)
      await expect(
        runReview(id, () => new Promise(() => {}), 20),
      ).rejects.toThrow("verification failed");
    expect(await prisma.review.findUnique({ where: { id } })).toMatchObject({
      jobStatus: "FAILED",
      jobAttempts: 3,
      status: "FAILED",
    });
  } finally {
    await cleanup();
  }
});

test("the worker stores coverage without source and invalidates it on a changed base", async () => {
  vi.stubEnv("GITHUB_WEBHOOK_SECRET", "test");
  const github = await import("../lib/github/pull-requests");
  const fetch = vi
    .spyOn(github, "fetchSnapshot")
    .mockImplementation(async ({ baseSha, headSha }) => ({
      baseSha,
      headSha,
      totals: {
        title: "Exercise review coverage",
        additions: 15,
        deletions: 4,
      },
      totalFiles: 2,
      files: [
        {
          filename: "test.ts",
          status: "added",
          additions: 1,
          deletions: 0,
          patch: "@@ -0,0 +1 @@\n+private content",
        },
      ],
    }));
  const { send, repo, payload, cleanup } = await setupPR();
  try {
    await send("coverage");
    const where = { repositoryId: repo.id };
    const read = () => prisma.review.findFirstOrThrow({ where });
    await runReview((await read()).id);
    const row = await read();
    expect(row.diffCoverage).toMatchObject({
      partial: true,
      unlisted: 1,
      includedFiles: 1,
      chunkCount: 1,
    });
    expect(JSON.stringify(row.diffCoverage)).not.toContain("private content");
    expect(row.changeSummary).toMatchObject({
      headSha: payload.pull_request.head.sha,
      additions: 15,
      deletions: 4,
      unlisted: 1,
    });
    expect(JSON.stringify(row.changeSummary)).not.toContain("private content");
    await send("changed-base", {
      ...payload,
      pull_request: { ...payload.pull_request, base: { sha: "d".repeat(40) } },
    });
    expect(await read()).toMatchObject({
      jobStatus: "QUEUED",
      diffCoverage: null,
      changeSummary: null,
    });
  } finally {
    fetch.mockRestore();
    await cleanup();
  }
});

test("stores a local review once and clears stale evidence on a changed base", async () => {
  vi.stubEnv("GITHUB_WEBHOOK_SECRET", "test");
  const { send, repo, payload, cleanup } = await setupPR();
  try {
    await send("local");
    const read = () =>
      prisma.review.findFirstOrThrow({
        where: { repositoryId: repo.id },
        include: { findings: true },
      });
    const id = (await read()).id;
    const check = vi.fn(async () => ({
      coverage: {
        baseSha: payload.pull_request.base.sha,
        headSha: payload.pull_request.head.sha,
        totalFiles: 1,
        includedFiles: 1,
        partial: false,
        unlisted: 0,
        skipped: [],
        chunkCount: 1,
      },
      model: "local",
      summary: "One issue",
      findings: [
        {
          path: "sample.js",
          category: "null-handling" as const,
          severity: "HIGH" as const,
          title: "Null user",
          explanation: "Reading name on null throws.",
          startLine: 2,
          endLine: 2,
          evidence: "return user.name;",
          suggestion: "Guard against null.",
          confidence: 0.85,
        },
      ],
    }));
    await runReview(id, check);
    await runReview(id, check);
    expect(check).toHaveBeenCalledTimes(1);
    expect(await read()).toMatchObject({
      status: "COMPLETED",
      model: "local",
      findings: [
        { startLine: 2, evidence: "return user.name;", confidence: 0.85 },
      ],
    });
    await send("local-new-base", {
      ...payload,
      pull_request: { ...payload.pull_request, base: { sha: "d".repeat(40) } },
    });
    expect(await read()).toMatchObject({
      jobStatus: "QUEUED",
      model: null,
      findings: [],
    });
  } finally {
    await cleanup();
  }
});
