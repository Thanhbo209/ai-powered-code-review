import { expect, test, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "../app/api/auth/github/callback/route";
import { loginUrl } from "../lib/github/oauth";
import { digest } from "../lib/github/session";

vi.mock("server-only", () => ({}));
vi.mock("../lib/env", () => ({ env: {} }));
vi.mock("../lib/prisma", () => ({ prisma: {} }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "original.verifier" }), delete() {} }),
}));

test("login uses PKCE without exposing the verifier or client secret", () => {
  vi.stubEnv("GITHUB_CLIENT_ID", "client");
  vi.stubEnv("GITHUB_CLIENT_SECRET", "private-secret");
  const url = loginUrl("state", "private-verifier")!;
  expect(url.searchParams.get("code_challenge")).toBe(digest("private-verifier"));
  expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  expect(url.href).not.toContain("private-");
  vi.unstubAllEnvs();
});

test("rejects a mismatched state before exchanging the code", async () => {
  const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error());
  const response = await GET(new NextRequest("http://localhost/?code=sample&state=wrong"));
  expect(response.headers.get("location")).toContain("error=login");
  expect(fetch).not.toHaveBeenCalled();
});
