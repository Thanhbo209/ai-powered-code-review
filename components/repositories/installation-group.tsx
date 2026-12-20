import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogClose,
  DialogDescription,
} from "@/components/ui/dialog";
import { useTransition } from "react";
import { GitBranch, RefreshCw, BookMarked, Unplug } from "lucide-react";
import { updateRepository } from "@/actions/repositories";
import type { repositoryDashboard } from "@/lib/github/repositories";

type Props = {
  id: string;
  group: Awaited<ReturnType<typeof repositoryDashboard>>["groups"][number];
  canManage: boolean;
};

function RepositoryName({ fullName }: { fullName: string }) {
  const nameStart = fullName.indexOf("/") + 1;
  return (
    <h3>
      {fullName.slice(0, nameStart)}
      <span>{fullName.slice(nameStart)}</span>
    </h3>
  );
}

export function InstallationGroup({ id, group, canManage }: Props) {
  const [pending, startTransition] = useTransition();
  return (
    <article className="repo-list">
      <header className="nm-between">
        <h2>All Repository | @{group.accountLogin}</h2>
        {canManage && (
          <div className="nm-row">
            <form
              action={updateRepository.bind(null, id, "sync", group.externalId)}
            >
              <Button variant="plain" type="submit" className="nm-button">
                <RefreshCw size={15} />
                Sync
              </Button>
            </form>
            <Dialog>
              <DialogTrigger className="nm-button">
                <Unplug size={15} />
                Disconnect
              </DialogTrigger>
              <DialogContent className="nm-popup">
                <DialogTitle>Disconnect @{group.accountLogin}?</DialogTitle>
                <DialogDescription>
                  This will disable reviews for every repository in this
                  installation.
                </DialogDescription>
                <form
                  className="nm-between"
                  action={updateRepository.bind(
                    null,
                    id,
                    "disconnect",
                    group.externalId,
                  )}
                >
                  <DialogClose className="nm-button">Cancel</DialogClose>
                  <Button
                    variant="plain"
                    type="submit"
                    className="nm-button primary"
                  >
                    Disconnect
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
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
              <RepositoryName fullName={repo.fullName} />
              <p>
                <GitBranch size={14} />
                {repo.defaultBranch} · {repo.isPrivate ? "Private" : "Public"} ·
                Config v{repo.configurationRevision}
              </p>
            </div>
          </div>
          {canManage ? (
            <label className="nm-row review-switch">
              Reviews {repo.reviewEnabled ? "on" : "off"}
              <Switch
                aria-label={"Reviews for " + repo.fullName}
                checked={repo.reviewEnabled}
                disabled={pending}
                onCheckedChange={(checked) =>
                  startTransition(async () => {
                    await updateRepository(
                      id,
                      checked ? "enable" : "disable",
                      repo.id,
                    );
                  })
                }
              />
            </label>
          ) : (
            <span>Reviews {repo.reviewEnabled ? "on" : "off"}</span>
          )}
        </div>
      ))}
    </article>
  );
}
