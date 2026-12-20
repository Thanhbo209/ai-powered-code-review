import "server-only";

import { prisma } from "../prisma";
import { AccessError } from "../server/errors";
import { requireWorkspaceAccess } from "../dal/workspaces";
import type { Session } from "../auth/session";
import { userInstallations, userRepositoryIds } from "./client";
import {
  managers,
  requireManager,
  requireUserInstallation,
  disableInstallation,
  syncInstallation,
} from "./installations";

export async function repositoryDashboard(
  session: Session,
  workspaceId: string,
) {
  const { role } = await requireWorkspaceAccess(session, workspaceId);
  const links = await prisma.installation.findMany({
    where: { workspaceId, active: true },
    select: { id: true, accountLogin: true, externalId: true, syncedAt: true },
    orderBy: { accountLogin: "asc" },
  });
  const remote = await userInstallations(session);
  const accounts = remote.filter(
    (item) => !item.suspended_at && item.account && "login" in item.account,
  );
  const groups = [];
  for (const link of links) {
    if (!accounts.some((item) => String(item.id) === link.externalId)) continue;
    const ids = await userRepositoryIds(session, link.externalId);
    const repositories = await prisma.repository.findMany({
      where: {
        accessible: true,
        installationId: link.id,
        githubRepositoryId: { in: ids },
        installation: {
          workspaceId,
          active: true,
          workspace: { memberships: { some: { userId: session.userId } } },
        },
      },
      select: {
        id: true,
        fullName: true,
        defaultBranch: true,
        isPrivate: true,
        reviewEnabled: true,
        configurationRevision: true,
      },
      orderBy: { fullName: "asc" },
    });
    groups.push({ ...link, repositories });
  }
  const available = accounts.flatMap((item) => {
    if (
      !item.account ||
      !("login" in item.account) ||
      links.some((link) => link.externalId === String(item.id))
    )
      return [];
    return [{ externalId: String(item.id), login: item.account.login }];
  });
  return { groups, available, canManage: role === "OWNER" || role === "ADMIN" };
}

export async function manageLink(
  session: Session,
  workspaceId: string,
  externalId: string,
  action: "sync" | "disconnect",
) {
  await requireManager(session, workspaceId);
  const link = await prisma.installation.findFirst({
    where: { workspaceId, externalId, active: true },
  });
  if (!link) throw new AccessError("NOT_FOUND");
  await requireUserInstallation(session, externalId);
  if (action === "disconnect")
    return disableInstallation(externalId, workspaceId);
  await syncInstallation(externalId, workspaceId, session.userId);
}

export async function toggleReview(
  session: Session,
  workspaceId: string,
  repositoryId: string,
  enabled: boolean,
) {
  await requireManager(session, workspaceId);
  const repo = await prisma.repository.findFirst({
    where: {
      id: repositoryId,
      accessible: true,
      installation: { workspaceId, active: true },
    },
    select: {
      githubRepositoryId: true,
      installation: { select: { externalId: true } },
    },
  });
  if (!repo) throw new AccessError("NOT_FOUND");
  const allowed = await userRepositoryIds(
    session,
    repo.installation.externalId,
  );
  if (!allowed.includes(repo.githubRepositoryId))
    throw new AccessError("FORBIDDEN");
  const result = await prisma.repository.updateMany({
    where: {
      id: repositoryId,
      accessible: true,
      installation: {
        externalId: repo.installation.externalId,
        active: true,
        workspaceId,
        workspace: {
          memberships: {
            some: { userId: session.userId, role: { in: [...managers] } },
          },
        },
      },
    },
    data: { reviewEnabled: enabled },
  });
  if (!result.count) throw new AccessError("NOT_FOUND");
}
