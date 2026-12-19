import "server-only";

import { Octokit } from "@octokit/rest";
import { z } from "zod";
import { prisma } from "../prisma";
import { appOrigin, digest } from "./session";

const config = z.object({
  GITHUB_CLIENT_ID: z.string().min(1),
  GITHUB_CLIENT_SECRET: z.string().min(1),
});

export function loginUrl(state: string, verifier: string) {
  const credentials = config.safeParse(process.env);
  if (!credentials.success) return null;
  const url = new URL("https://github.com/login/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: credentials.data.GITHUB_CLIENT_ID,
    redirect_uri: appOrigin() + "/api/auth/github/callback",
    state, code_challenge: digest(verifier), code_challenge_method: "S256",
  }).toString();
  return url;
}

export async function authenticate(code: string, verifier: string) {
  const credentials = config.parse(process.env);
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST", headers: { Accept: "application/json" },
    cache: "no-store", signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({
      client_id: credentials.GITHUB_CLIENT_ID,
      client_secret: credentials.GITHUB_CLIENT_SECRET,
      code, code_verifier: verifier, redirect_uri: appOrigin() + "/api/auth/github/callback",
    }),
  });
  if (!response.ok) throw new Error("OAuth exchange failed");
  const { access_token: token, expires_in } = z.object({
    access_token: z.string().min(1), expires_in: z.number().int().positive().optional(),
  }).parse(await response.json());
  const { data } = await new Octokit({ auth: token, log: consoleLogger }).users.getAuthenticated();
  const githubId = String(data.id);
  const profile = { username: data.login, avatarUrl: data.avatar_url };
  const user = await prisma.user.upsert({
    where: { externalId: githubId }, update: profile,
    create: {
      externalId: githubId, ...profile,
      memberships: { create: { role: "OWNER", workspace: { create: {
        name: data.login + "’s workspace", slug: "github-" + githubId,
      } } } },
    },
    select: { id: true },
  });
  return { session: { userId: user.id, githubId, token }, ttl: Math.min(expires_in ?? 3600, 3600) };
}

// Keep provider request details out of application logs.
export const consoleLogger = { debug() {}, info() {}, warn() {}, error() {} };
