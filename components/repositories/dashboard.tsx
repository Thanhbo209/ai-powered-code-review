import Link from "next/link";
import { InstallationGroup } from "./installation-group";
import { BookMarked, Plus } from "lucide-react";
import { Brand } from "@/components/brand";
import { signOut } from "@/actions/auth";
import { install } from "@/actions/install";
import { updateRepository } from "@/actions/repositories";
import type { listWorkspaces } from "@/lib/dal/workspaces";
import type { repositoryDashboard } from "@/lib/github/repositories";

type Props = {
  username: string;
  memberships: Awaited<ReturnType<typeof listWorkspaces>>;
  id?: string;
  manager: boolean;
  configured: boolean;
  notice?: string;
  data: Awaited<ReturnType<typeof repositoryDashboard>> | null;
};

const notices = new Map([
  [
    "denied",
    "Couldn’t complete that action. Check your GitHub permissions and workspace role, then try again.",
  ],
  [
    "connected",
    "GitHub connected. Choose which repositories should receive reviews.",
  ],
  ["connect", "Installation connected."],
  ["sync", "Repository access refreshed."],
  [
    "disconnect",
    "Workspace disconnected. Your GitHub installation is unchanged.",
  ],
  ["enable", "Automatic reviews enabled."],
  ["disable", "Automatic reviews disabled."],
]);
const button =
  "cursor-pointer border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-100";

export function RepositoryDashboard({
  username,
  memberships,
  id,
  manager,
  configured,
  notice,
  data,
}: Props) {
  return (
    <main className="min-h-screen bg-white text-black">
      <header className="border-b border-black">
        <div className="mx-auto flex flex-wrap max-w-6xl items-center justify-between gap-4 px-5 py-5">
          <Brand />
          <form action={signOut}>
            <button className="cursor-pointer text-sm text-zinc-700 hover:underline">
              Sign out<span className="hidden sm:inline"> @{username}</span>
            </button>
          </form>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 md:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="Workspaces">
          <h2 className="mb-3 text-xs font-semibold tracking-widest text-zinc-500 uppercase">
            Workspaces
          </h2>
          {memberships.map(({ workspace: w, role }) => (
            <Link
              key={w.id}
              href={"/repositories?workspace=" + w.id}
              aria-current={w.id === id ? "page" : undefined}
              className="block break-words p-3 text-sm font-medium hover:bg-zinc-100 aria-[current=page]:bg-[#002FA7] aria-[current=page]:text-white"
            >
              {w.name}
              <span className="mt-1 block text-xs font-normal capitalize">
                {role.toLowerCase()}
              </span>
            </Link>
          ))}
        </nav>
        <section className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-4xl font-semibold tracking-[-.05em] lg:text-6xl">
              Repositories
            </h1>
            {id && manager && configured && (
              <form action={install.bind(null, id)}>
                <button className="flex cursor-pointer items-center gap-2 bg-[#002FA7] px-4 py-2.5 text-sm font-semibold text-white hover:bg-black">
                  <Plus size={16} /> Install GitHub App
                </button>
              </form>
            )}
          </div>
          {notice && notices.has(notice) && (
            <p
              role="status"
              className="border-l-4 border-[#002FA7] bg-[#F7F7F8] p-4 text-sm"
            >
              {notices.get(notice)}
            </p>
          )}
          {!id ? (
            <p>No workspace memberships found.</p>
          ) : !configured ? (
            <p>GitHub App configuration is incomplete.</p>
          ) : !data ? (
            <p role="alert">
              GitHub access could not be verified. Sign in again or try later.
            </p>
          ) : (
            <>
              {data.groups.length === 0 && (
                <div className="border-y border-black bg-[#F7F7F8] px-6 py-10">
                  <BookMarked className="mb-5 text-[#002FA7]" />
                  <h2 className="font-semibold">
                    No accessible repositories yet
                  </h2>
                  <p className="mt-2 text-sm text-zinc-600">
                    {manager
                      ? "Install the app on selected repositories or connect an existing installation."
                      : "Ask a workspace admin to connect GitHub."}
                  </p>
                </div>
              )}
              {data.canManage &&
                data.available.map((item) => (
                  <form
                    key={item.externalId}
                    className="flex flex-wrap gap-4 items-center justify-between border bg-white p-4"
                    action={updateRepository.bind(
                      null,
                      id,
                      "connect",
                      item.externalId,
                    )}
                  >
                    <span>@{item.login}</span>
                    <button className={button}>Connect installation</button>
                  </form>
                ))}
              {data.groups.map((group) => (
                <InstallationGroup
                  key={group.id}
                  id={id}
                  group={group}
                  canManage={data.canManage}
                />
              ))}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
