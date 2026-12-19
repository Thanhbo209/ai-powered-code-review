import "server-only";

import { z } from "zod";
import type { MembershipRole } from "../generated/prisma/client";
import { prisma } from "../prisma";
import { AccessError } from "../server/errors";

// Only pass identities established by a server-side session verifier.
export type Viewer = { userId: string } | null;

function requireUserId(viewer: Viewer) {
  if (!viewer || !z.uuid().safeParse(viewer.userId).success) {
    throw new AccessError("UNAUTHENTICATED");
  }
  return viewer.userId;
}

const workspaceFields = { id: true, name: true, slug: true } as const;

export async function listWorkspaces(viewer: Viewer) {
  const userId = requireUserId(viewer);
  return prisma.membership.findMany({
    where: { userId },
    select: { role: true, workspace: { select: workspaceFields } },
    orderBy: { workspace: { slug: "asc" } },
  });
}

export async function requireWorkspaceAccess(
  viewer: Viewer,
  workspaceId: string,
  allowedRoles?: readonly MembershipRole[],
) {
  const userId = requireUserId(viewer);
  if (!z.uuid().safeParse(workspaceId).success) throw new AccessError("NOT_FOUND");

  const membership = await prisma.membership.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    select: { role: true, workspace: { select: workspaceFields } },
  });
  // Missing workspaces and missing memberships are indistinguishable.
  if (!membership) throw new AccessError("NOT_FOUND");
  if (allowedRoles && !allowedRoles.includes(membership.role)) {
    throw new AccessError("FORBIDDEN");
  }
  return membership;
}

export async function getWorkspaceRepository(
  viewer: Viewer,
  workspaceId: string,
  repositoryId: string,
) {
  const userId = requireUserId(viewer);
  if (!z.uuid().safeParse(workspaceId).success || !z.uuid().safeParse(repositoryId).success) {
    throw new AccessError("NOT_FOUND");
  }

  // Check membership in the same query that reads the protected record.
  const repository = await prisma.repository.findFirst({
    where: {
      id: repositoryId, accessible: true,
      installation: {
        active: true,
        workspaceId,
        workspace: { memberships: { some: { userId } } },
      },
    },
    select: {
      id: true, fullName: true, defaultBranch: true,
      isPrivate: true, reviewEnabled: true, configurationRevision: true,
    },
  });
  if (!repository) throw new AccessError("NOT_FOUND");
  return repository;
}
