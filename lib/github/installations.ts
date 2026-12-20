import "server-only";

import { prisma } from "../prisma";
import { AccessError } from "../server/errors";
import { requireWorkspaceAccess } from "../dal/workspaces";
import { installationSnapshot, isGone, userInstallations } from "./client";
import type { Session } from "../auth/session";

export const managers = ["OWNER", "ADMIN"] as const;
type Snapshot = NonNullable<Awaited<ReturnType<typeof installationSnapshot>>>;
type Link = {
  id: string;
  workspaceId: string;
  externalId: string;
  syncVersion: number;
};

export async function requireManager(session: Session, workspaceId: string) {
  return requireWorkspaceAccess(session, workspaceId, managers);
}

export async function requireUserInstallation(
  session: Session,
  externalId: string,
) {
  const installations = await userInstallations(session);
  const installation = installations.find(
    (i) => String(i.id) === externalId && !i.suspended_at,
  );
  if (!installation) throw new AccessError("FORBIDDEN");
  return installation;
}

async function applySnapshot(
  link: Link,
  snapshot: Snapshot,
  userId?: string,
  activate = false,
) {
  return prisma.$transaction(
    async (tx) => {
      // A concurrent removal or newer sync invalidates this snapshot.
      const updated = await tx.installation.updateMany({
        where: {
          id: link.id,
          workspaceId: link.workspaceId,
          ...(!activate && { active: true }),
          syncVersion: link.syncVersion,
          ...(userId && {
            workspace: {
              memberships: { some: { userId, role: { in: [...managers] } } },
            },
          }),
        },
        data: {
          active: true,
          accountLogin: snapshot.login,
          syncedAt: new Date(),
          syncVersion: { increment: 1 },
        },
      });
      if (!updated.count) throw new AccessError("FORBIDDEN");

      await tx.repository.updateMany({
        where: {
          installationId: link.id,
          githubRepositoryId: {
            notIn: snapshot.repositories.map((r) => r.githubRepositoryId),
          },
        },
        data: { accessible: false, reviewEnabled: false },
      });
      const existing = await tx.repository.findMany({
        where: {
          githubRepositoryId: {
            in: snapshot.repositories.map((repo) => repo.githubRepositoryId),
          },
        },
        include: {
          installation: { select: { active: true, workspaceId: true } },
        },
      });
      const byId = new Map(
        existing.map((repo) => [repo.githubRepositoryId, repo]),
      );
      const added = snapshot.repositories.filter(
        (repo) => !byId.has(repo.githubRepositoryId),
      );
      if (added.length) {
        await tx.repository.createMany({
          data: added.map((repo) => ({
            ...repo,
            installationId: link.id,
            accessible: true,
          })),
        });
      }
      for (const repo of snapshot.repositories) {
        const current = byId.get(repo.githubRepositoryId);
        if (!current) continue;
        if (
          current.installation.workspaceId !== link.workspaceId ||
          (current.installationId !== link.id && current.installation.active)
        ) {
          throw new AccessError("FORBIDDEN");
        }
        if (
          current.accessible &&
          current.installationId === link.id &&
          current.fullName === repo.fullName &&
          current.defaultBranch === repo.defaultBranch &&
          current.isPrivate === repo.isPrivate
        )
          continue;
        await tx.repository.update({
          where: { id: current.id },
          data: {
            ...repo,
            installationId: link.id,
            accessible: true,
            ...(!current.accessible && { reviewEnabled: false }),
          },
        });
      }
    },
    { timeout: 30000 },
  );
}

export async function connectInstallation(
  session: Session,
  workspaceId: string,
  externalId: string,
) {
  await requireManager(session, workspaceId);
  const userLink = await requireUserInstallation(session, externalId);
  const previous = await prisma.installation.findUnique({
    where: { externalId },
  });
  if (previous && previous.workspaceId !== workspaceId)
    throw new AccessError("FORBIDDEN");
  const snapshot = await installationSnapshot(externalId);
  if (!snapshot || String(userLink.account?.id) !== snapshot.accountId)
    throw new AccessError("FORBIDDEN");

  // An organization member with partial repo access cannot claim the installation.
  if (snapshot.type === "Organization") {
    const proof = await prisma.webhookEvent.findFirst({
      where: {
        eventType: "installation",
        action: "created",
        status: "PROCESSED",
        AND: [
          {
            payload: {
              path: ["installation", "id"],
              equals: Number(externalId),
            },
          },
          {
            payload: {
              path: ["sender", "id"],
              equals: Number(session.githubId),
            },
          },
        ],
      },
      select: { id: true },
    });
    if (!proof) throw new AccessError("FORBIDDEN");
  } else if (
    snapshot.type !== "User" ||
    snapshot.accountId !== session.githubId
  ) {
    throw new AccessError("FORBIDDEN");
  }
  const link =
    previous ??
    (await prisma.installation.create({ data: { workspaceId, externalId } }));
  await applySnapshot(link, snapshot, session.userId, true);
}

export async function disableInstallation(
  externalId: string,
  workspaceId?: string,
) {
  await prisma.$transaction(async (tx) => {
    const where = { externalId, workspaceId };
    await tx.installation.updateMany({
      where,
      data: { active: false, syncVersion: { increment: 1 } },
    });
    await tx.repository.updateMany({
      where: { installation: where },
      data: { accessible: false, reviewEnabled: false },
    });
  });
}

export async function syncInstallation(
  externalId: string,
  workspaceId?: string,
  userId?: string,
) {
  const link = await prisma.installation.findFirst({
    where: { externalId, workspaceId, active: true },
  });
  if (!link) return;
  let snapshot;
  try {
    snapshot = await installationSnapshot(externalId);
  } catch (error) {
    if (!isGone(error)) throw error;
  }
  if (!snapshot) return disableInstallation(externalId, link.workspaceId);
  await applySnapshot(link, snapshot, userId);
}
