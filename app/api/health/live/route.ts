import { apiHandler } from "@/lib/server/api";

export const GET = apiHandler("/api/health/live", async () =>
  Response.json({ status: "ok" }),
);
