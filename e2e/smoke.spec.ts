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

test("anonymous users see sign-in and cannot browse repositories", async ({ page }) => {
  await page.goto("/repositories");
  await expect(page.getByRole("link", { name: "Continue with GitHub" })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/api/auth/github/callback?code=invalid&state=invalid");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("sign-in failed");
});

test("sign-in layout fits desktop and mobile viewports", async ({ page }, testInfo) => {
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Continue with GitHub" })).toBeInViewport();
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: testInfo.outputPath("sign-in-" + width + ".png"), fullPage: true });
  }
});

test("GitHub authorization redirects with the local callback and PKCE", async ({ request, baseURL }) => {
  const response = await request.get("/api/auth/github", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  const location = new URL(response.headers().location);
  expect(location.origin + location.pathname).toBe("https://github.com/login/oauth/authorize");
  expect(location.searchParams.get("client_id")).toBe("playwright-client");
  expect(location.searchParams.get("redirect_uri")).toBe(baseURL + "/api/auth/github/callback");
  expect(location.searchParams.get("code_challenge_method")).toBe("S256");
  expect(location.href).not.toContain("playwright-secret");
  expect(response.headers()["set-cookie"]).toContain("HttpOnly");
});
