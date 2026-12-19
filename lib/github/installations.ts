import "server-only";

import { prisma } from "../prisma";
import { AccessError } from "../server/errors";
import { requireWorkspaceAccess } from "../dal/workspaces";
import { installationAccount, userInstallations } from "./client";
import type { Session } from "./session";

const managers = ["OWNER", "ADMIN"] as const;
export async function requireManager(session: Session, workspaceId: string) {
  return requireWorkspaceAccess(session, workspaceId, managers);
}

export async function requireUserInstallation(session: Session, externalId: string) {
  const installations = await userInstallations(session);
  const installation = installations.find(i => String(i.id) === externalId && !i.suspended_at);
  if (!installation) throw new AccessError("FORBIDDEN");
  return installation;
}

export async function connectInstallation(session: Session, workspaceId: string, externalId: string) {
  await requireManager(session, workspaceId);
  const userLink = await requireUserInstallation(session, externalId);
  const previous = await prisma.installation.findUnique({ where: { externalId } });
  if (previous && previous.workspaceId !== workspaceId) throw new AccessError("FORBIDDEN");
  const snapshot = await installationAccount(externalId);
  if (!snapshot || String(userLink.account?.id) !== snapshot.accountId) throw new AccessError("FORBIDDEN");

  // An organization member with partial repo access cannot claim the installation.
  if (snapshot.type === "Organization") {
    const proof = await prisma.webhookEvent.findFirst({
      where: { eventType: "installation", action: "created", status: "PROCESSED",
        AND: [
          { payload: { path: ["installation", "id"], equals: Number(externalId) } },
          { payload: { path: ["sender", "id"], equals: Number(session.githubId) } },
        ] },
      select: { id: true },
    });
    if (!proof) throw new AccessError("FORBIDDEN");
  } else if (snapshot.type !== "User" || snapshot.accountId !== session.githubId) {
    throw new AccessError("FORBIDDEN");
  }
  if (!previous) {
    await prisma.installation.create({ data: { workspaceId, externalId, accountLogin: snapshot.login } });
  }
}
