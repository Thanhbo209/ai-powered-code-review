import "server-only";

import Redis from "ioredis";
import { env } from "../env";
import { prisma } from "../prisma";

const timeoutMs = 2000;

async function pingRedis() {
  const client = new Redis(env.REDIS_URL, {
    lazyConnect: true,
    connectTimeout: timeoutMs,
    commandTimeout: timeoutMs,
    retryStrategy: () => null,
  });
  // Connection failures are reported by the readiness result.
  client.on("error", () => {});
  try {
    await client.connect();
    return (await client.ping()) === "PONG";
  } finally {
    client.disconnect();
  }
}

async function withinDeadline(check: Promise<boolean>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      check,
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), timeoutMs);
      }),
    ]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function readiness() {
  const [postgres, redis] = await Promise.all([
    withinDeadline(prisma.workspace.findFirst({ select: { id: true } }).then(() => true)),
    withinDeadline(pingRedis()),
  ]);
  return { postgres, redis };
}
