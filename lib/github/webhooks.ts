import "server-only";

import { z } from "zod";
import { prisma } from "../prisma";
import { disableInstallation, syncInstallation } from "./installations";
import { receivePullRequest } from "./receive-pull-request";

const id = z.number().int().positive();
const eventSchema = z.object({
  action: z.string().min(1),
  installation: z.object({ id }),
  sender: z.object({ id }),
  repositories_removed: z.array(z.object({ id })).optional(),
  repository: z.object({ id }).optional(),
});

export async function processDelivery(
  deliveryId: string,
  eventType: string,
  payload: unknown,
) {
  if (eventType === "pull_request")
    return receivePullRequest(deliveryId, payload);
  const parsed = eventSchema.safeParse(payload);
  if (!parsed.success)
    return Response.json({ error: "INVALID_PAYLOAD" }, { status: 400 });
  const event = parsed.data;
  const externalId = String(event.installation.id);
  // Retain only the fields required for access changes and installation proof.
  await prisma.webhookEvent.createMany({
    data: [{ deliveryId, eventType, action: event.action, payload: event }],
    skipDuplicates: true,
  });
  const claimed = await prisma.webhookEvent.updateMany({
    where: { deliveryId, eventType, status: { in: ["PENDING", "FAILED"] } },
    data: {
      status: "PROCESSING",
      attempts: { increment: 1 },
      errorMessage: null,
    },
  });
  if (!claimed.count) return Response.json({ status: "duplicate" });

  try {
    if (
      eventType === "installation" &&
      ["deleted", "suspend"].includes(event.action)
    ) {
      await disableInstallation(externalId);
    } else {
      const removed =
        event.repositories_removed?.map((r) => BigInt(r.id)) ?? [];
      if (
        eventType === "repository" &&
        event.action === "deleted" &&
        event.repository
      ) {
        removed.push(BigInt(event.repository.id));
      }
      if (removed.length) {
        // Revoke before any external calls. A failed refresh must leave access off.
        await prisma.$transaction(async (tx) => {
          await tx.installation.updateMany({
            where: { externalId },
            data: { syncVersion: { increment: 1 } },
          });
          await tx.repository.updateMany({
            where: {
              installation: { externalId },
              githubRepositoryId: { in: removed },
            },
            data: { accessible: false, reviewEnabled: false },
          });
        });
      }
      if (event.action !== "removed" && event.action !== "deleted") {
        await syncInstallation(externalId);
      }
    }
    await prisma.webhookEvent.update({
      where: { deliveryId },
      data: { status: "PROCESSED", processedAt: new Date() },
    });
    return Response.json({ status: "processed" });
  } catch {
    await prisma.webhookEvent.update({
      where: { deliveryId },
      data: { status: "FAILED", errorMessage: "Installation refresh failed" },
    });
    return Response.json({ error: "SYNC_FAILED" }, { status: 503 });
  }
}
