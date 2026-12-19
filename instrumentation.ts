import type { Instrumentation } from "next";
import { log } from "./lib/server/logger";

export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const id = request.headers["x-request-id"];
  const digest = error instanceof Error && "digest" in error ? error.digest : undefined;
  log("error", "request.failed", {
    requestId: typeof id === "string" ? id : crypto.randomUUID(),
    route: context.routePath,
    digest: typeof digest === "string" ? digest : undefined,
  });
};
