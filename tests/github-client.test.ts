import { generateKeyPairSync } from "node:crypto";
import { afterEach, expect, test, vi } from "vitest";
import { installationSnapshot } from "../lib/github/client";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("looks up an installation as the app before requesting an installation token", async () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  vi.stubEnv("GITHUB_PRIVATE_KEY", privateKey.export({ format: "pem", type: "pkcs1" }).toString());
  vi.stubEnv("GITHUB_APP_ID", "123");
  vi.stubEnv("GITHUB_APP_SLUG", "test-app");
  vi.stubEnv("GITHUB_WEBHOOK_SECRET", "test");
  const fetchMock = vi.fn(async (url: string) => {
    const path = new URL(url).pathname;
    if (path === "/app/installations/42") {
      return Response.json({ id: 42, account: { id: 7, login: "tester" }, target_type: "User" });
    }
    if (path === "/app/installations/42/access_tokens") {
      return Response.json({ token: "test", expires_at: new Date(Date.now() + 3600000).toISOString() });
    }
    if (path === "/installation/repositories") {
      // Octokit's pagination reads the final URL from the fetch response.
      const response = Response.json({ total_count: 0, repositories: [] });
      return Object.defineProperty(response, "url", { value: url });
    }
    throw new Error("Unexpected GitHub request");
  });
  vi.stubGlobal("fetch", fetchMock);
  await expect(installationSnapshot("42")).resolves.toMatchObject({ accountId: "7", repositories: [] });
  expect(fetchMock).toHaveBeenCalledTimes(3);
});
