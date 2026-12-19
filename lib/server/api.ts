import "server-only";

import { AccessError } from "./errors";
import { log } from "./logger";

export function apiHandler(
  route: string,
  handler: (request: Request) => Promise<Response>,
) {
  return async (request: Request) => {
    const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
    const start = performance.now();
    let response: Response;
    let code: string | undefined;
    try {
      response = await handler(request);
    } catch (error) {
      const known = error instanceof AccessError;
      code = known ? error.code : "INTERNAL_ERROR";
      response = Response.json({ error: code, requestId }, { status: known ? error.status : 500 });
    }
    const status = response.status;
    response.headers.set("x-request-id", requestId);
    response.headers.set("cache-control", "no-store");
    log(status >= 500 ? "error" : status >= 400 ? "warn" : "info", "api.response", {
      route, requestId, status, code, durationMs: Math.round(performance.now() - start),
    });
    return response;
  };
}
