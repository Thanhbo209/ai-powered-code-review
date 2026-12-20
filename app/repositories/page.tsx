import { Suspense } from "react";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { RepositoryDashboard } from "@/components/repositories/dashboard";
import { requireSession } from "@/lib/auth/session";
import { listWorkspaces } from "@/lib/dal/workspaces";
import { appSlug } from "@/lib/github/config";
import { repositoryDashboard } from "@/lib/github/repositories";
import { FailedJobs } from "@/components/repositories/failed-jobs";
import { workspaceActivity } from "@/lib/dal/activity";
import { RecentActivity } from "@/components/repositories/activity";

type Params = Promise<{ workspace?: string; notice?: string }>;

async function Dashboard({ params }: { params: Params }) {
  await io();
  const viewer = await requireSession();
  const memberships = await listWorkspaces(viewer);
  const { workspace, notice } = await params;
  const current = workspace
    ? memberships.find((m) => m.workspace.id === workspace)
    : memberships[0];
  if (workspace && !current) notFound();
  const id = current?.workspace.id;
  const slug = appSlug();
  const data =
    id && slug ? await repositoryDashboard(viewer, id).catch(() => null) : null;
  const manager = current?.role === "OWNER" || current?.role === "ADMIN";
  const repositoryIds =
    data?.groups.flatMap((group) =>
      group.repositories.map((repo) => repo.id),
    ) ?? [];
  const activity =
    id && data
      ? await workspaceActivity(viewer.userId, id, repositoryIds)
      : null;

  return (
    <RepositoryDashboard
      key={id}
      username={viewer.username}
      avatarUrl={viewer.avatarUrl}
      memberships={memberships}
      id={id}
      manager={manager}
      configured={Boolean(slug)}
      notice={notice}
      data={data}
      activity={activity && <RecentActivity {...activity} />}
      failures={
        id && data && manager ? (
          <FailedJobs
            workspaceId={id}
            userId={viewer.userId}
            repositoryIds={repositoryIds}
          />
        ) : null
      }
    />
  );
}

export default function Page({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<p className="p-8">Checking repository access…</p>}>
      <Dashboard params={searchParams} />
    </Suspense>
  );
}
