import "server-only";

import { z } from "zod";

export const oauthConfig = z.object({
  GITHUB_CLIENT_ID: z.string().trim().min(1),
  GITHUB_CLIENT_SECRET: z.string().trim().min(1),
});

export function registrationUrl(origin: string) {
  const url = new URL("https://github.com/settings/apps/new");
  url.search = new URLSearchParams({
    url: origin,
    "callback_urls[]": origin + "/api/auth/github/callback",
    setup_url: origin + "/api/github/setup",
    request_oauth_on_install: "false",
    public: "false",
    contents: "read",
    pull_requests: "write",
    "events[]": "pull_request",
    webhook_active: "false",
  }).toString();
  return url.href;
}
