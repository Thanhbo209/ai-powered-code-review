import { sign } from "@octokit/webhooks-methods";
import { afterEach, expect, test, vi } from "vitest";
import { POST } from "../app/api/github/webhook/route";
import { processDelivery } from "../lib/github/webhooks";

vi.mock("server-only", () => ({}));
vi.mock("../lib/github/webhooks", () => ({
  processDelivery: vi.fn(async () => Response.json({ status: "processed" })),
}));

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

test("only accepts a verified signature over the exact request bytes", async () => {
  vi.stubEnv("GITHUB_WEBHOOK_SECRET", "test-only");
  const body = JSON.stringify({ action: "added" });
  const signature = await sign("test-only", body);
  const request = (payload: string) => new Request("https://example.test/api/github/webhook", {
    method: "POST", body: payload, headers: {
      "x-hub-signature-256": signature, "x-github-event": "installation_repositories",
      "x-github-delivery": "test-delivery",
    },
  });
  expect((await POST(request(body + " "))).status).toBe(401);
  expect((await POST(request("{invalid"))).status).toBe(401);
  const malformed = request(body);
  malformed.headers.set("x-hub-signature-256", "sha256=aa");
  expect((await POST(malformed)).status).toBe(401);
  const invalid = request("{invalid");
  invalid.headers.set("x-hub-signature-256", await sign("test-only", "{invalid"));
  expect((await POST(invalid)).status).toBe(400);
  expect(processDelivery).not.toHaveBeenCalled();
  expect((await POST(request(body))).status).toBe(200);
  expect(processDelivery).toHaveBeenCalledWith("test-delivery", "installation_repositories", { action: "added" });
});
