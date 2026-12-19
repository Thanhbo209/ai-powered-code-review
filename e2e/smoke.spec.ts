import { expect, test } from "@playwright/test";

test("homepage renders in Chromium", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  expect(response?.headers()["x-request-id"]).toBeTruthy();
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("health checks are fresh, correlated and backed by running services", async ({ request }) => {
  const live = await request.get("/api/health/live", {
    headers: { "x-request-id": "untrusted" },
  });
  expect(live.status()).toBe(200);
  expect(await live.json()).toEqual({ status: "ok" });
  const ready = await request.get("/api/health/ready");
  expect(ready.status()).toBe(200);
  expect(await ready.json()).toEqual({
    status: "ready", checks: { postgres: true, redis: true },
  });
  for (const response of [live, ready]) {
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(response.headers()["x-request-id"]).toMatch(/^[\da-f-]{36}$/);
  }
  expect(live.headers()["x-request-id"]).not.toBe(ready.headers()["x-request-id"]);
});
