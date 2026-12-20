import { createHmac, timingSafeEqual } from "node:crypto";
import { apiHandler } from "@/lib/server/api";
import { processDelivery } from "@/lib/github/webhooks";

export const POST = apiHandler("/api/github/webhook", async (request) => {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret)
    return Response.json({ error: "NOT_CONFIGURED" }, { status: 503 });
  const signature = request.headers.get("x-hub-signature-256");
  const body = Buffer.from(await request.arrayBuffer());
  const expected = createHmac("sha256", secret).update(body).digest();
  if (
    !signature ||
    !/^sha256=[a-f0-9]{64}$/.test(signature) ||
    !timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex"))
  ) {
    return Response.json({ error: "INVALID_SIGNATURE" }, { status: 401 });
  }
  const event = request.headers.get("x-github-event");
  const delivery = request.headers.get("x-github-delivery");
  if (!event || !delivery || delivery.length > 128) {
    return Response.json({ error: "INVALID_HEADERS" }, { status: 400 });
  }
  if (
    ![
      "pull_request",
      "installation",
      "installation_repositories",
      "repository",
    ].includes(event)
  ) {
    return Response.json({ status: "ignored" });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(body),
    );
  } catch {
    return Response.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  return processDelivery(delivery, event, payload);
});
