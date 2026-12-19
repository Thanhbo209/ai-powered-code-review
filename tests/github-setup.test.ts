import { expect, test, vi } from "vitest";
import { consumeIntent, installationUrl } from "../lib/github/setup";

const store = vi.hoisted(() => new Map<string, string>());
vi.mock("server-only", () => ({}));
vi.mock("../lib/github/config", () => ({ appSlug: () => "test-app" }));
vi.mock("../lib/github/installations", () => ({ requireManager: vi.fn() }));
vi.mock("../lib/github/session", () => ({
  digest: (token: string) => "hash-" + token,
  randomToken: () => "a".repeat(43),
  sessionStore: () => ({
    set: (key: string, value: string) => store.set(key, value),
    getdel: (key: string) => { const raw = store.get(key); store.delete(key); return raw; },
  }),
}));

test("binds an installation to one workspace and one session, once", async () => {
  const session = { token: "secret", userId: crypto.randomUUID(), githubId: "9" };
  const workspace = crypto.randomUUID();
  const url = new URL(await installationUrl(session, workspace));
  expect(url.href).not.toContain(session.token);
  const state = url.searchParams.get("state");
  expect(await consumeIntent(session, state)).toBe(workspace);
  await expect(consumeIntent(session, state)).rejects.toMatchObject({ status: 403 });
  await installationUrl(session, workspace);
  await expect(consumeIntent({ ...session, token: "other" }, state)).rejects.toMatchObject({ status: 403 });
});
