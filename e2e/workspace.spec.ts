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
  try {
    await db.query(
      "INSERT INTO users (id, external_id, username) VALUES ($1,$2,'workspace-test')",
      [userId, githubId],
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
