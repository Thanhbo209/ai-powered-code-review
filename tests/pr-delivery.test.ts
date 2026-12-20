import { test, vi, expect, afterEach } from "vitest";
import { setupPR } from "./pr-fixture";
import { prisma } from "../lib/prisma";

vi.mock("server-only", () => ({}));
afterEach(() => vi.unstubAllEnvs());
test("signed concurrent delivery replay queues once and newer pushes supersede old work", async () => {
  vi.stubEnv("GITHUB_WEBHOOK_SECRET", "test");
  const { send, repo, payload, scope, cleanup } = await setupPR();
  try {
    const result = await Promise.all([send("1"), send("1")]);
    expect(result.map((r) => r.status).sort()).toEqual([200, 202]);
    expect(await (await send("2")).json()).toEqual({ status: "duplicate" });
    const where = { repositoryId: repo.id };
    expect(await prisma.review.count({ where })).toBe(1);
    expect(
      await prisma.webhookEvent.count({ where: { deliveryId: scope + "1" } }),
    ).toBe(1);
    const newer = {
      ...payload,
      action: "synchronize",
      before: payload.pull_request.head.sha,
      pull_request: {
        ...payload.pull_request,
        updated_at: "2026-12-01T00:01:00Z",
        head: { sha: "c".repeat(40) },
      },
    };
    expect((await send("3", newer)).status).toBe(202);
    expect(await (await send("4")).json()).toEqual({ status: "ignored" });
    expect(
      await prisma.review.count({ where: { ...where, jobStatus: "QUEUED" } }),
    ).toBe(1);
    expect(
      await prisma.review.count({ where: { ...where, status: "SUPERSEDED" } }),
    ).toBe(1);
    expect(await prisma.pullRequest.findFirst({ where })).toMatchObject({
      headSha: newer.pull_request.head.sha,
      baseSha: payload.pull_request.base.sha,
    });
  } finally {
    await cleanup();
  }
});
test("disabled repositories and unrelated installations never queue", async () => {
  vi.stubEnv("GITHUB_WEBHOOK_SECRET", "test");
  const { send, repo, payload, cleanup } = await setupPR();
  try {
    expect(
      await (
        await send("wrong", { ...payload, installation: { id: 1 } })
      ).json(),
    ).toEqual({ status: "ignored" });
    await prisma.repository.update({
      where: { id: repo.id },
      data: { reviewEnabled: false },
    });
    expect(await (await send("disabled")).json()).toEqual({
      status: "ignored",
    });
    expect(
      await prisma.review.count({ where: { repositoryId: repo.id } }),
    ).toBe(0);
  } finally {
    await cleanup();
  }
});
