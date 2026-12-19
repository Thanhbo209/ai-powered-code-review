import { Suspense } from "react";
import { GitPullRequest, LockKeyhole } from "lucide-react";

type Params = Promise<{ error?: string }>;

async function Notice({ params }: { params: Params }) {
  const { error } = await params;
  if (!error) return null;
  return <p role="alert" className="mt-5 text-sm text-amber-300">
    {error === "configuration" ? "GitHub sign-in needs app credentials. See the setup guide." : "GitHub sign-in failed. Please try again."}
  </p>;
}

export default function Home({ searchParams }: { searchParams: Params }) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#101918] px-6 text-white">
      <section className="w-full max-w-md">
        <GitPullRequest className="mb-8 size-10 text-emerald-300" />
        <p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-300">AI code review</p>
        <h1 className="mt-4 text-5xl font-semibold tracking-tight">Your repositories, under your control.</h1>
        <p className="mt-5 leading-7 text-zinc-300">Sign in to manage your workspace and choose which repositories receive pull request reviews.</p>
        <a className="mt-8 block rounded-lg bg-emerald-300 px-5 py-3 text-center font-semibold text-zinc-950 hover:bg-emerald-200" href="/api/auth/github">Continue with GitHub</a>
        <p className="mt-4 flex items-center gap-2 text-sm text-zinc-400"><LockKeyhole size={15} />You choose repository access separately.</p>
        <Suspense><Notice params={searchParams} /></Suspense>
      </section>
    </main>
  );
}
