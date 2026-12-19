import { Suspense } from "react";
import { ArrowUpRight, GitBranch, LockKeyhole, SlidersHorizontal } from "lucide-react";
import { Brand } from "./brand";

type Params = Promise<{ error?: string }>;

async function Notice({ params }: { params: Params }) {
  const { error } = await params;
  if (!error) return null;
  return <p role="alert" className="login-notice">
    {error === "configuration" ? "GitHub sign-in needs app credentials. See the setup guide." : "GitHub sign-in failed. Please try again."}
  </p>;
}

function BranchDiagram() {
  return <div className="branch-art" aria-hidden="true">
    <svg viewBox="0 0 480 480" fill="none">
      <g stroke="currentColor" strokeWidth="32">
        <path d="M120 -800V1280" />
        <path d="M360 -800V120C360 280 120 200 120 360" />
      </g>
      <g fill="white" stroke="currentColor" strokeWidth="24">
        <circle cx="120" cy="120" r="43"/>
        <circle cx="360" cy="120" r="43"/>
      </g>
      <circle cx="120" cy="360" r="56" fill="currentColor"/>
      <path d="m95 360 17 17 34-36" stroke="white" strokeWidth="12" />
      <g stroke="currentColor" strokeWidth="5">
        <path d="M340 360h40m-20-20v40M220 120h40m-20-20v40" />
      </g>
    </svg>
  </div>;
}

export default function Home({ searchParams }: { searchParams: Params }) {
  return (
    <main className="login">
      <header><Brand /></header>
      <section className="login-grid">
        <div className="login-copy">
          <h1>Choose what<br/>gets <span>reviewed.</span></h1>
          <p>Sign in to manage your workspaces and turn on AI pull request reviews for selected GitHub repositories.</p>
          <a href="/api/auth/github">Continue with GitHub <ArrowUpRight size={23}/></a>
          <Suspense><Notice params={searchParams} /></Suspense>
        </div>
        <BranchDiagram />
      </section>
      <footer>
        <div><LockKeyhole aria-hidden="true"/>Sign in with your GitHub account.</div>
        <div><GitBranch aria-hidden="true"/>Choose repositories during installation.</div>
        <div><SlidersHorizontal aria-hidden="true"/>Enable reviews per repository.</div>
      </footer>
    </main>
  );
}
