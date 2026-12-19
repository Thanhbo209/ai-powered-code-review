import { Suspense } from "react";
import {
  ArrowUpRight,
  GitBranch,
  LockKeyhole,
  SlidersHorizontal,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { BranchDiagram } from "./branch-diagram";

type Params = Promise<{ error?: string }>;

async function Notice({ params }: { params: Params }) {
  const { error } = await params;
  if (!error) return null;
  return (
    <p role="alert" className="login-notice">
      {error === "configuration"
        ? "GitHub sign-in needs app credentials. See the setup guide."
        : "GitHub sign-in failed. Please try again."}
    </p>
  );
}

export function SignIn({ searchParams }: { searchParams: Params }) {
  return (
    <main className="login">
      <header>
        <Brand />
      </header>
      <section className="login-grid">
        <div className="login-copy">
          <h1>
            Choose what
            <br />
            gets <span>reviewed.</span>
          </h1>
          <p>
            Sign in to manage your workspaces and turn on AI pull request
            reviews for selected GitHub repositories.
          </p>
          <a href="/api/auth/github">
            Continue with GitHub <ArrowUpRight size={23} />
          </a>
          <Suspense>
            <Notice params={searchParams} />
          </Suspense>
        </div>
        <BranchDiagram />
      </section>
      <footer>
        <div>
          <LockKeyhole aria-hidden="true" />
          Sign in with your GitHub account.
        </div>
        <div>
          <GitBranch aria-hidden="true" />
          Choose repositories during installation.
        </div>
        <div>
          <SlidersHorizontal aria-hidden="true" />
          Enable reviews per repository.
        </div>
      </footer>
    </main>
  );
}
