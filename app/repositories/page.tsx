import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { GitBranch, BookMarked, RefreshCw, Plus } from "lucide-react";
import { requireSession } from "@/lib/github/session";
import { appSlug } from "@/lib/github/config";
import { repositoryDashboard } from "@/lib/github/repositories";
import { listWorkspaces } from "@/lib/dal/workspaces";
import { Brand } from "../brand";
import { install } from "./connect";
import { signOut, updateRepository } from "./actions";

type Params = Promise<{ workspace?: string; notice?: string }>;
const notices = new Map([
  ["denied", "Couldn’t complete that action. Check your GitHub permissions and workspace role, then try again."],
  ["connected", "GitHub connected. Choose which repositories should receive reviews."],
  ["connect", "Installation connected."], ["sync", "Repository access refreshed."],
  ["disconnect", "Workspace disconnected. Your GitHub installation is unchanged."],
  ["enable", "Automatic reviews enabled."], ["disable", "Automatic reviews disabled."],
]);
const button = "cursor-pointer border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-100";

async function Dashboard({ params }: { params: Params }) {
  await io();
  const viewer = await requireSession();
  const memberships = await listWorkspaces(viewer);
  const { workspace, notice } = await params;
  const current = workspace ? memberships.find(m => m.workspace.id === workspace) : memberships[0];
  if (workspace && !current) notFound();
  const id = current?.workspace.id;
  const slug = appSlug();
  const data = id && slug ? await repositoryDashboard(viewer, id).catch(() => null) : null;
  const manager = current?.role === "OWNER" || current?.role === "ADMIN";

  return (
    <main className="min-h-screen bg-white text-black">
      <header className="border-b border-black">
        <div className="mx-auto flex flex-wrap max-w-6xl items-center justify-between gap-4 px-5 py-5">
          <Brand />
          <form action={signOut}><button className="cursor-pointer text-sm text-zinc-700 hover:underline">Sign out<span className="hidden sm:inline"> @{viewer.username}</span></button></form>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 md:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="Workspaces">
          <h2 className="mb-3 text-xs font-semibold tracking-widest text-zinc-500 uppercase">Workspaces</h2>
          {memberships.map(({workspace: w, role}) => (
            <Link key={w.id} href={"/repositories?workspace=" + w.id}
              aria-current={w.id === id ? "page" : undefined}
              className="block break-words p-3 text-sm font-medium hover:bg-zinc-100 aria-[current=page]:bg-[#002FA7] aria-[current=page]:text-white">
              {w.name}<span className="mt-1 block text-xs font-normal capitalize">{role.toLowerCase()}</span>
            </Link>
          ))}
        </nav>
        <section className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-4xl font-semibold tracking-[-.05em] lg:text-6xl">Repositories</h1>
            {id && manager && slug && <form action={install.bind(null, id)}>
              <button className="flex cursor-pointer items-center gap-2 bg-[#002FA7] px-4 py-2.5 text-sm font-semibold text-white hover:bg-black"><Plus size={16}/> Install GitHub App</button>
            </form>}
          </div>
          {notice && notices.has(notice) && <p role="status" className="border-l-4 border-[#002FA7] bg-[#F7F7F8] p-4 text-sm">{notices.get(notice)}</p>}
          {!id ? <p>No workspace memberships found.</p> : !slug ? <p>GitHub App configuration is incomplete.</p> : !data ?
            <p role="alert">GitHub access could not be verified. Sign in again or try later.</p> :
            <>
              {data.groups.length === 0 && <div className="border-y border-black bg-[#F7F7F8] px-6 py-10">
                <BookMarked className="mb-5 text-[#002FA7]"/>
                <h2 className="font-semibold">No accessible repositories yet</h2>
                <p className="mt-2 text-sm text-zinc-600">{manager ? "Install the app on selected repositories or connect an existing installation." : "Ask a workspace admin to connect GitHub."}</p>
              </div>}
              {data.canManage && data.available.map(item => (
                <form key={item.externalId} className="flex flex-wrap gap-4 items-center justify-between border bg-white p-4"
                  action={updateRepository.bind(null, id, "connect", item.externalId)}>
                  <span>@{item.login}</span><button className={button}>Connect installation</button>
                </form>
              ))}
              {data.groups.map(group => (
                <article key={group.id} className="overflow-hidden border-y border-black bg-white">
                  <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-[#F7F7F8] p-5">
                    <h2 className="text-xl font-semibold">@{group.accountLogin}</h2>
                    {data.canManage && <div className="flex flex-wrap items-center gap-3">
                      <form action={updateRepository.bind(null, id, "sync", group.externalId)}>
                        <button className={button + " flex items-center gap-2"}><RefreshCw size={14}/>Sync</button>
                      </form>
                      <form action={updateRepository.bind(null, id, "disconnect", group.externalId)}>
                        <button className="cursor-pointer text-sm text-[#002FA7] hover:underline">Disconnect</button>
                      </form>
                    </div>}
                  </header>
                  {!group.repositories.length && <p className="p-5 text-sm">No repositories available. Check the selection in GitHub.</p>}
                  {group.repositories.map(repo => (
                    <div key={repo.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-100 p-5">
                      <div className="min-w-0">
                        <h3 className="font-medium break-all">{repo.fullName}</h3>
                        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-600">
                          <GitBranch size={14}/>{repo.defaultBranch} · {repo.isPrivate ? "Private" : "Public"} · Config v{repo.configurationRevision}
                        </p>
                      </div>
                      {data.canManage ? <form action={updateRepository.bind(null, id, repo.reviewEnabled ? "disable" : "enable", repo.id)}>
                        <button role="switch" aria-label={"Reviews for " + repo.fullName} aria-checked={repo.reviewEnabled}
                          className="flex cursor-pointer items-center gap-3 text-sm font-medium">
                          Reviews {repo.reviewEnabled ? "on" : "off"}
                          <span className={"flex w-10 p-1 " + (repo.reviewEnabled ? "justify-end bg-[#002FA7]" : "bg-zinc-300")}>
                            <span className="size-4 bg-white"/>
                          </span>
                        </button>
                      </form> : <span className="text-sm">Reviews {repo.reviewEnabled ? "on" : "off"}</span>}
                    </div>
                  ))}
                </article>
              ))}
            </>}
        </section>
      </div>
    </main>
  );
}

export default function Page({ searchParams }: { searchParams: Params }) {
  return <Suspense fallback={<p className="p-8">Checking repository access…</p>}><Dashboard params={searchParams} /></Suspense>;
}
