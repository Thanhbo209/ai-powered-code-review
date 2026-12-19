import { verify } from "@octokit/webhooks-methods";
import { apiHandler } from "@/lib/server/api";
import { processDelivery } from "@/lib/github/webhooks";

export const POST = apiHandler("/api/github/webhook", async request => {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "NOT_CONFIGURED" }, { status: 503 });
  const signature = request.headers.get("x-hub-signature-256");
  const body = await request.text();
  if (!signature || !body || !(await verify(secret, body, signature))) {
    return Response.json({ error: "INVALID_SIGNATURE" }, { status: 401 });
  }
  const event = request.headers.get("x-github-event");
  const delivery = request.headers.get("x-github-delivery");
  if (!event || !delivery || delivery.length > 128) {
    return Response.json({ error: "INVALID_HEADERS" }, { status: 400 });
  }
  if (!["installation", "installation_repositories", "repository"].includes(event)) {
    return Response.json({ status: "ignored" });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return Response.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  return processDelivery(delivery, event, payload);
});
