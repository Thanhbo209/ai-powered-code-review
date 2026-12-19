import { GitBranch, RefreshCw, BookMarked, Unplug } from "lucide-react";
import { updateRepository } from "@/actions/repositories";
import type { repositoryDashboard } from "@/lib/github/repositories";

type Props = {
  id: string;
  group: Awaited<ReturnType<typeof repositoryDashboard>>["groups"][number];
  canManage: boolean;
};

export function InstallationGroup({ id, group, canManage }: Props) {
  return (
    <article className="nm-flat repo-list">
      <header className="nm-between">
        <h2>@{group.accountLogin}</h2>
        {canManage && (
          <div className="nm-row">
            <form
              action={updateRepository.bind(null, id, "sync", group.externalId)}
            >
              <button className="nm-button">
                <RefreshCw size={15} />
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
              onSubmit={(event) => {
                if (
                  !confirm(
                    "Disconnect this installation and disable its reviews?",
                  )
                )
                  event.preventDefault();
              }}
            >
              <button className="nm-button">
                <Unplug size={15} />
                Disconnect
              </button>
            </form>
          </div>
        )}
      </header>
      {!group.repositories.length && (
        <p>No repositories available. Check the selection in GitHub.</p>
      )}
      {group.repositories.map((repo, index) => (
        <div
          key={repo.id}
          className="nm-between repo-row slide-bounce"
          style={{ animationDelay: Math.min(index, 8) * 65 + "ms" }}
        >
          <div className="nm-row repo-name">
            <span className="nm-inset">
              <BookMarked size={17} />
            </span>
            <div>
              <h3>{repo.fullName}</h3>
              <p>
                <GitBranch size={14} />
                {repo.defaultBranch} · {repo.isPrivate ? "Private" : "Public"} ·
                Config v{repo.configurationRevision}
              </p>
            </div>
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
                className="nm-button review-switch"
              >
                Reviews {repo.reviewEnabled ? "on" : "off"}
                <span className="nm-inset switch-track" />
              </button>
            </form>
          ) : (
            <span>Reviews {repo.reviewEnabled ? "on" : "off"}</span>
          )}
        </div>
      ))}
    </article>
  );
}
