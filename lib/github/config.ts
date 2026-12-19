import "server-only";
import { z } from "zod";

export const appConfig = z.object({
  GITHUB_APP_ID: z.string().regex(/^[1-9]\d*$/),
  GITHUB_APP_SLUG: z.string().regex(/^[\w-]+$/),
  GITHUB_PRIVATE_KEY: z.string().min(1),
  GITHUB_WEBHOOK_SECRET: z.string().min(1),
});

export function appSlug() {
  const result = appConfig.safeParse(process.env);
  return result.success ? result.data.GITHUB_APP_SLUG : null;
}
