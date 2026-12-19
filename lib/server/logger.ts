import "server-only";

type LogFields = {
  requestId: string;
  route: string;
  status?: number;
  durationMs?: number;
  code?: string;
  digest?: string;
};

// Explicit fields keep raw requests, credentials and exception text out of logs.
export function log(
  level: "info" | "warn" | "error",
  event: string,
  { requestId, route, status, durationMs, code, digest }: LogFields,
) {
  console[level](
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      event,
      requestId,
      route,
      status,
      durationMs,
      code,
      digest,
    }),
  );
}
