import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Redis from "ioredis";
import { z } from "zod";
import { env } from "../env";
import { prisma } from "../prisma";

export const randomToken = () => randomBytes(32).toString("base64url");
export const digest = (value: string) => createHash("sha256").update(value).digest("base64url");

let store: Redis | undefined;
export function sessionStore() {
  if (!store) {
    store = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1, commandTimeout: 4000 });
    store.on("error", () => {}); // Commands reject without exposing Redis connection details.
  }
  return store;
}

export function appOrigin() {
  const url = new URL(process.env.APP_URL || "http://localhost:3000");
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) {
    throw new Error("APP_URL requires HTTPS");
  }
  return url.origin;
}

export function cookieOptions(maxAge: number) {
  return { httpOnly: true, sameSite: "lax" as const, secure: appOrigin().startsWith("https:"), path: "/", maxAge };
}

const sessionSchema = z.object({
  userId: z.uuid(), githubId: z.string().regex(/^\d+$/), token: z.string().min(1),
});
export type Session = z.infer<typeof sessionSchema>;

export async function clearSession() {
  const jar = await cookies();
  const previous = jar.get("review-session")?.value;
  if (previous) await sessionStore().del("session:" + digest(previous));
  jar.delete("review-session");
}

export async function startSession(session: Session, ttl: number) {
  await clearSession();
  const key = randomToken();
  await sessionStore().set("session:" + digest(key), JSON.stringify(session), "EX", ttl);
  (await cookies()).set("review-session", key, cookieOptions(ttl));
}

export async function requireSession() {
  const key = (await cookies()).get("review-session")?.value;
  if (!key) redirect("/");
  const raw = await sessionStore().get("session:" + digest(key));
  if (!raw) redirect("/");
  const session = sessionSchema.parse(JSON.parse(raw));
  const user = await prisma.user.findUnique({
    where: { id: session.userId, externalId: session.githubId },
    select: { username: true, avatarUrl: true },
  });
  if (!user) redirect("/");
  return { ...session, ...user };
}
