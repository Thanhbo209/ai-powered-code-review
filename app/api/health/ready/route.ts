import { apiHandler } from "@/lib/server/api";
import { readiness } from "@/lib/server/health";

export const GET = apiHandler("/api/health/ready", async () => {
  const checks = await readiness();
  const ready = checks.postgres && checks.redis;
  return Response.json(
    { status: ready ? "ready" : "unavailable", checks },
    { status: ready ? 200 : 503 },
  );
});
