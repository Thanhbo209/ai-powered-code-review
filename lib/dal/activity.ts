import "server-only";
import { prisma } from "../prisma";
import { Prisma } from "../generated/prisma/client";
import type {
  ReviewJobStatus,
  ReviewStatus,
  WebhookStatus,
} from "../generated/prisma/client";

export type Activity = {
  reviewId: string | null;
  id: string;
  kind: string;
  action: string | null;
  at: Date;
  name: string;
  number: number | null;
  title: string | null;
  sha: string | null;
  delivery: WebhookStatus | null;
  review: ReviewStatus | null;
  job: ReviewJobStatus | null;
};

// IDs come from repositoryDashboard's GitHub access intersection, never the browser.
// Recheck active membership, installation and repository state in the same query.
export async function workspaceActivity(
  userId: string,
  workspaceId: string,
  repositoryIds: string[],
) {
  if (!repositoryIds.length) return { recent: [], pending: [] };
  const allowed = Prisma.sql`
    SELECT r.*, i.external_id, i.account_login
    FROM repositories r
    JOIN installations i ON i.id = r.installation_id
    JOIN memberships m ON m.workspace_id = i.workspace_id
    WHERE i.workspace_id = ${workspaceId}::uuid AND m.user_id = ${userId}::uuid
      AND i.active AND r.accessible AND r.id = ANY(${repositoryIds}::uuid[])
  `;
  const [recent, pending] = await Promise.all([
    prisma.$queryRaw<Activity[]>`
      WITH allowed AS (${allowed}),
      accounts AS (SELECT DISTINCT external_id, account_login FROM allowed)
      SELECT e.id, v.id AS "reviewId", e.event_type AS kind, e.action, e.received_at AT TIME ZONE 'UTC' AS "at",
        COALESCE(r.full_name, a.account_login, 'GitHub App') AS name,
        p.number, p.title, e.payload #>> '{pull_request,head,sha}' AS sha,
        e.status::text AS delivery, v.status::text AS review, v.job_status::text AS job
      FROM webhook_events e
      JOIN accounts a ON a.external_id = e.payload #>> '{installation,id}'
      LEFT JOIN allowed r ON r.external_id = a.external_id
        AND r.github_repository_id::text = e.payload #>> '{repository,id}'
      LEFT JOIN pull_requests p ON p.repository_id = r.id
        AND p.github_pull_request_id::text = e.payload #>> '{pull_request,id}'
      LEFT JOIN LATERAL (
        SELECT id, status, job_status FROM reviews
        WHERE pull_request_id = p.id AND repository_id = r.id
          AND head_sha = e.payload #>> '{pull_request,head,sha}'
        ORDER BY configuration_revision DESC LIMIT 1
      ) v ON true
      WHERE r.id IS NOT NULL OR (e.event_type IN ('installation','installation_repositories')
        AND e.payload #>> '{repository,id}' IS NULL)
      ORDER BY e.received_at DESC, e.id DESC LIMIT 30
    `,
    prisma.$queryRaw<Activity[]>`
      WITH allowed AS (${allowed})
      SELECT v.id, v.id AS "reviewId", 'pull_request' AS kind, NULL AS action, v.created_at AT TIME ZONE 'UTC' AS "at",
        r.full_name AS name, p.number, p.title, v.head_sha AS sha, NULL AS delivery,
        v.status::text AS review, v.job_status::text AS job
      FROM allowed r
      JOIN pull_requests p ON p.repository_id = r.id
      JOIN reviews v ON v.repository_id = r.id AND v.pull_request_id = p.id
      WHERE r.review_enabled AND p.state = 'OPEN' AND v.status = 'PENDING'
        AND v.head_sha = p.head_sha AND v.configuration_revision = r.configuration_revision
      ORDER BY v.created_at DESC, v.id DESC
    `,
  ]);
  return { recent, pending };
}
