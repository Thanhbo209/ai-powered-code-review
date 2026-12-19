import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireSession, clearSession } from "@/lib/github/session";
import { listWorkspaces } from "@/lib/dal/workspaces";

async function signOut() {
  "use server";
  await clearSession();
  redirect("/");
}

async function Workspaces() {
  const viewer = await requireSession();
  const memberships = await listWorkspaces(viewer);
  return <main className="mx-auto max-w-5xl p-8">
    <form action={signOut}><button>Sign out @{viewer.username}</button></form>
    <h1 className="mt-12 text-3xl font-semibold">Workspaces</h1>
    {memberships.map(({workspace}) => <p key={workspace.id}>{workspace.name}</p>)}
  </main>;
}

export default function Page() {
  return <Suspense fallback={<p>Loading workspaces…</p>}><Workspaces /></Suspense>;
}
