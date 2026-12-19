import { expect, test, vi } from "vitest";
import { apiHandler } from "../lib/server/api";
import { AccessError } from "../lib/server/errors";
import { GET as ready } from "../app/api/health/ready/route";
import { GET as live } from "../app/api/health/live/route";
import { readiness } from "../lib/server/health";

vi.mock("server-only", () => ({}));
vi.mock("../lib/server/health", () => ({ readiness: vi.fn() }));

const request = () => new Request("https://example.test/?secret=private", {
  headers: { "x-request-id": "trace", authorization: "private" },
});

test("maps access errors to safe responses", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const handler = apiHandler("/example", async () => { throw new AccessError("FORBIDDEN"); });
  const response = await handler(request());
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ error: "FORBIDDEN", requestId: "trace" });
});

test("correlates unexpected failures without disclosing error text or credentials", async () => {
  const output = vi.spyOn(console, "error").mockImplementation(() => {});
  const handler = apiHandler("/example", async () => { throw new Error("private"); });
  const response = await handler(request());
  expect(response.status).toBe(500);
  expect(response.headers.get("x-request-id")).toBe("trace");
  expect(await response.json()).toEqual({ error: "INTERNAL_ERROR", requestId: "trace" });
  const line = output.mock.calls[0][0];
  expect(JSON.parse(line)).toMatchObject({ level: "error", requestId: "trace", status: 500 });
  expect(line).not.toContain("private");
});

test("liveness stays independent when a dependency fails", async () => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect((await live(request())).status).toBe(200);
  expect(readiness).not.toHaveBeenCalled();
  for (const checks of [{ postgres: false, redis: true }, { postgres: true, redis: false }]) {
    vi.mocked(readiness).mockResolvedValueOnce(checks);
    const response = await ready(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "unavailable", checks });
  }
});
