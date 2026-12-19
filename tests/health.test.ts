import { afterEach, expect, test, vi } from "vitest";
import { readiness } from "../lib/server/health";

const probes = vi.hoisted(() => ({
  findFirst: vi.fn(),
  ping: vi.fn(),
  disconnect: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("../lib/env", () => ({ env: { REDIS_URL: "redis://localhost" } }));
vi.mock("../lib/prisma", () => ({ prisma: { workspace: { findFirst: probes.findFirst } } }));
vi.mock("ioredis", () => ({
  default: class {
    on() {}
    async connect() {}
    ping = probes.ping;
    disconnect = probes.disconnect;
  },
}));

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

test("an empty database is ready but a Redis rejection is not", async () => {
  probes.findFirst.mockResolvedValueOnce(null);
  probes.ping.mockRejectedValueOnce(new Error("unavailable"));
  await expect(readiness()).resolves.toEqual({ postgres: true, redis: false });
  expect(probes.disconnect).toHaveBeenCalledOnce();
});

test("returns a bounded failure for a stalled query", async () => {
  vi.useFakeTimers();
  probes.findFirst.mockReturnValueOnce(new Promise(() => {}));
  probes.ping.mockResolvedValueOnce("PONG");
  const result = readiness();
  await vi.advanceTimersByTimeAsync(2000);
  await expect(result).resolves.toEqual({ postgres: false, redis: true });
});
