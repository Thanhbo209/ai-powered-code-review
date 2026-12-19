import { ThemeToggle } from "@/components/neumorphic";
import { Suspense } from "react";
import {
  ArrowUpRight,
  GitBranch,
  LockKeyhole,
  SlidersHorizontal,
} from "lucide-react";
import { connection } from "next/server";
import { oauthConfig, registrationUrl } from "@/lib/auth/config";
import { appOrigin } from "@/lib/auth/session";
import { Brand } from "@/components/brand";
import { BranchDiagram } from "./branch-diagram";

type Params = Promise<{ error?: string }>;

async function GitHubAccess({ params }: { params: Params }) {
  await connection();
  if (!oauthConfig.safeParse(process.env).success) {
    if (process.env.NODE_ENV !== "development") {
      return (
        <p role="status" className="login-notice">
          GitHub sign-in is unavailable. Contact the site administrator.
        </p>
      );
    }
    return (
      <>
        <a
          className="nm-button primary"
          href={registrationUrl(appOrigin())}
          target="_blank"
          rel="noopener noreferrer"
        >
          Register GitHub App <ArrowUpRight size={23} />
        </a>
        <p role="status" className="login-notice">
          To enable sign-in, save the GitHub App’s client ID and client secret
          in your local .env file, then restart the app.
        </p>
      </>
    );
  }

  const { error } = await params;
  return (
    <>
      <a className="nm-button primary" href="/api/auth/github">
        Continue with GitHub <ArrowUpRight size={23} />
      </a>
      {error === "login" && (
        <p role="alert" className="login-notice">
          GitHub sign-in failed. Please try again.
        </p>
      )}
    </>
  );
}

export function SignIn({ searchParams }: { searchParams: Params }) {
  return (
    <main className="login">
      <header>
        <Brand />
        <ThemeToggle />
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
          <Suspense>
            <GitHubAccess params={searchParams} />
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
