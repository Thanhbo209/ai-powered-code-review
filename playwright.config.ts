import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL, browserName: "chromium" },
  webServer: {
    command: "pnpm exec next start --hostname 127.0.0.1 --port 3100",
    env: {
      APP_URL: baseURL,
      GITHUB_APP_SLUG: "",
      GITHUB_CLIENT_ID: "playwright-client",
      GITHUB_CLIENT_SECRET: "playwright-secret",
    },
    url: baseURL + "/api/health/live",
    timeout: 60_000,
  },
});
