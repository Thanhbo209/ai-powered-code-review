import "server-only";
import { z } from "zod";
import type { Session } from "../auth/session";
import { prisma } from "../prisma";
import { repositoryDashboard } from "../github/repositories";
import { findingSchema } from "../review-engine/finding-schema";
import { isCurrentPull, userRepositoryIds } from "../github/client";
import { managers } from "../github/installations";

export const states = [
  "QUEUED",
  "RUNNING",
  "PENDING",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
  "SUPERSEDED",
] as const;
export const filters = z.object({
  status: z.enum(states).optional().catch(undefined),
  severity: findingSchema.shape.severity.optional().catch(undefined),
  category: findingSchema.shape.category.optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(100000).catch(1),
});
export async function history(
  viewer: Session,
  workspaceId: string,
  query: unknown,
) {
  const connected = await prisma.installation.findFirst({
    where: {
      workspaceId,
      active: true,
      workspace: { memberships: { some: { userId: viewer.userId } } },
    },
    select: { id: true },
  });
  const { groups } = connected
    ? await repositoryDashboard(viewer, workspaceId)
    : { groups: [] };
  const ids = groups.flatMap((group) => group.repositories.map((r) => r.id));
  const { page, status, severity, category } = filters.parse(query);
  const state =
    status === "QUEUED" || status === "RUNNING"
      ? { jobStatus: status, status: "PENDING" as const }
      : status === "PENDING"
        ? {
            status,
            OR: [{ jobStatus: null }, { jobStatus: "COMPLETED" as const }],
          }
        : { status };
  const rows = await prisma.review.findMany({
    where: {
      ...state,
      repositoryId: { in: ids },
      repository: {
        accessible: true,
        installation: {
          active: true,
          workspaceId,
          workspace: { memberships: { some: { userId: viewer.userId } } },
        },
      },
      ...(severity || category
        ? { findings: { some: { severity, category } } }
        : {}),
    },
    select: {
      id: true,
      status: true,
      jobStatus: true,
      headSha: true,
      createdAt: true,
      updatedAt: true,
      completedAt: true,
      requestedAt: true,
      publishStatus: true,
      repository: { select: { fullName: true } },
      pullRequest: { select: { number: true, title: true } },
      findings: {
        select: { severity: true },
        orderBy: { severity: "asc" },
        take: 1,
      },
      _count: { select: { findings: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * 20,
    take: 21,
  });
  return {
    rows: rows.slice(0, 20),
    next: rows.length > 20,
    page,
    status,
    severity,
    category,
  };
}

export async function requestReview(viewer: Session, id: string) {
  if (!z.uuid().safeParse(id).success) return false;
  const access = {
    accessible: true,
    reviewEnabled: true,
    installation: {
      active: true,
      workspace: {
        memberships: {
          some: { userId: viewer.userId, role: { in: [...managers] } },
        },
      },
    },
  };
  const row = await prisma.review.findFirst({
    where: {
      id,
      repository: access,
      status: { in: ["FAILED", "COMPLETED"] },
      OR: [
        { publishStatus: null },
        { publishStatus: { in: ["FAILED", "PUBLISHED", "STALE"] } },
      ],
    },
    include: {
      repository: { include: { installation: true } },
      pullRequest: true,
    },
  });
  if (!row) return false;
  const { repository: repo, pullRequest: pr } = row;
  if (
    pr.headSha !== row.headSha ||
    pr.state !== "OPEN" ||
    row.configurationRevision !== repo.configurationRevision
  )
    return false;
  const externalId = repo.installation.externalId;
  if (
    !(await userRepositoryIds(viewer, externalId)).includes(
      repo.githubRepositoryId,
    )
  )
    return false;
  if (
    !(await isCurrentPull(
      {
        externalId,
        fullName: repo.fullName,
        repositoryId: repo.githubRepositoryId,
        pullRequestId: pr.githubPullRequestId,
        number: pr.number,
        baseSha: pr.baseSha,
        headSha: row.headSha,
      },
      AbortSignal.timeout(15000),
    ))
  )
    return false;
  const now = new Date();
  const updated = await prisma.review.updateMany({
    where: {
      id,
      status: row.status,
      updatedAt: row.updatedAt,
      pullRequest: { state: "OPEN", headSha: row.headSha, baseSha: pr.baseSha },
      repository: {
        ...access,
        installationId: repo.installationId,
        configurationRevision: row.configurationRevision,
      },
    },
    data: {
      status: "PENDING",
      jobStatus: "QUEUED",
      jobAttempts: 0,
      jobLease: null,
      dispatchAt: now,
      requestedAt: now,
      completedAt: null,
      errorMessage: null,
    },
  });
  return updated.count === 1;
}
