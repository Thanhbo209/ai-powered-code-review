import "dotenv/config";
import { createHash, randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import Redis from "ioredis";
import { Client } from "pg";

test("a server session opens only its own workspace and is invalidated on logout", async ({
  context,
  page,
  baseURL,
}, testInfo) => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const redis = new Redis(process.env.REDIS_URL!);
  const token = randomUUID();
  const key =
    "session:" + createHash("sha256").update(token).digest("base64url");
  const userId = randomUUID();
  const workspaceId = randomUUID();
  const githubId = String(parseInt(userId.slice(0, 12), 16));
  const avatarUrl = "https://avatars.githubusercontent.com/u/123?v=4";
  try {
    await page.route(avatarUrl, (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="20"/></svg>',
      }),
    );
    await db.query(
      "INSERT INTO users (id, external_id, username, avatar_url) VALUES ($1,$2,'workspace-test',$3)",
      [userId, githubId, avatarUrl],
    );
    await db.query(
      "INSERT INTO workspaces (id, name, slug) VALUES ($1,'Integration test',$2)",
      [workspaceId, workspaceId],
    );
    await db.query(
      "INSERT INTO memberships (user_id,workspace_id) VALUES ($1,$2)",
      [userId, workspaceId],
    );
    await redis.set(
      key,
      JSON.stringify({ userId, githubId, token: "test-only" }),
      "EX",
      60,
    );
    await context.addCookies([
      { name: "review-session", value: token, url: baseURL!, httpOnly: true },
    ]);
    await page.goto("/repositories");
    const avatar = page.getByRole("button", { name: /Account settings for/ });
    await expect(avatar.locator("img")).toHaveAttribute("src", avatarUrl);
    await expect(avatar.locator("img")).toHaveJSProperty("naturalWidth", 40);
    await expect(
      page.getByRole("link", { name: /Integration test/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Install GitHub App" }),
    ).toHaveCount(0);
    expect(await page.content()).not.toContain("test-only");
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 800 });
      expect(
        await page.evaluate(() => document.body.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await page.screenshot({
        path: testInfo.outputPath("workspace-" + width + ".png"),
      });
    }
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("link", { name: "Reviews", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Review history" }),
    ).toBeVisible();
    await expect(page.getByText(/No reviews yet/)).toBeVisible();
    await page.getByRole("combobox", { name: "Status" }).press("Enter");
    await expect(page.getByRole("listbox")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("combobox", { name: "Severity" }).click();
    await page.getByRole("option", { name: "High", exact: true }).click();
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL(/severity=HIGH/);
    await expect(page.getByText(/No reviews match/)).toBeVisible();
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 800 });
      expect(
        await page.evaluate(() => document.body.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
    await page.getByRole("link", { name: "Repositories", exact: true }).click();
    await expect(avatar).toBeVisible();
    await page.route(avatarUrl, (route) => route.abort());
    await page.reload();
    await expect(avatar).toHaveText("WO");
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Toggle color theme" })
      .click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.getByRole("button", { name: /Sign out/ }).click();
    await expect(page).toHaveURL(/\/$/);
    expect(await redis.exists(key)).toBe(0);
  } finally {
    await redis.del(key).finally(() => redis.disconnect());
    await db.query("DELETE FROM workspaces WHERE id=$1", [workspaceId]);
    await db.query("DELETE FROM users WHERE id=$1", [userId]);
    await db.end();
  }
});
