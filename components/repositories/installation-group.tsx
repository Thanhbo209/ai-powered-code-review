import { GitBranch, RefreshCw } from "lucide-react";
import { updateRepository } from "@/actions/repositories";
import type { repositoryDashboard } from "@/lib/github/repositories";

type Props = {
  id: string;
  group: Awaited<ReturnType<typeof repositoryDashboard>>["groups"][number];
  canManage: boolean;
};

export function InstallationGroup({ id, group, canManage }: Props) {
  return (
    <article className="overflow-hidden border-y border-black bg-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-[#F7F7F8] p-5">
        <h2 className="text-xl font-semibold">@{group.accountLogin}</h2>
        {canManage && (
          <div className="flex flex-wrap items-center gap-3">
            <form
              action={updateRepository.bind(null, id, "sync", group.externalId)}
            >
              <button
                className={
                  "flex cursor-pointer items-center gap-2 border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-100"
                }
              >
                <RefreshCw size={14} />
                Sync
              </button>
            </form>
            <form
              action={updateRepository.bind(
                null,
                id,
                "disconnect",
                group.externalId,
              )}
            >
              <button className="cursor-pointer text-sm text-[#002FA7] hover:underline">
                Disconnect
              </button>
            </form>
          </div>
        )}
      </header>
      {!group.repositories.length && (
        <p className="p-5 text-sm">
          No repositories available. Check the selection in GitHub.
        </p>
      )}
      {group.repositories.map((repo) => (
        <div
          key={repo.id}
          className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-100 p-5"
        >
          <div className="min-w-0">
            <h3 className="font-medium break-all">{repo.fullName}</h3>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-600">
              <GitBranch size={14} />
              {repo.defaultBranch} · {repo.isPrivate ? "Private" : "Public"} ·
              Config v{repo.configurationRevision}
            </p>
          </div>
          {canManage ? (
            <form
              action={updateRepository.bind(
                null,
                id,
                repo.reviewEnabled ? "disable" : "enable",
                repo.id,
              )}
            >
              <button
                role="switch"
                aria-label={"Reviews for " + repo.fullName}
                aria-checked={repo.reviewEnabled}
                className="flex cursor-pointer items-center gap-3 text-sm font-medium"
              >
                Reviews {repo.reviewEnabled ? "on" : "off"}
                <span
                  className={
                    "flex w-10 p-1 " +
                    (repo.reviewEnabled
                      ? "justify-end bg-[#002FA7]"
                      : "bg-zinc-300")
                  }
                >
                  <span className="size-4 bg-white" />
                </span>
              </button>
            </form>
          ) : (
            <span className="text-sm">
              Reviews {repo.reviewEnabled ? "on" : "off"}
            </span>
          )}
        </div>
      ))}
    </article>
  );
}
