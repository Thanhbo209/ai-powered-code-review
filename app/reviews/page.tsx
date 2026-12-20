import { Suspense } from "react";
import { ReviewRefresh } from "@/components/reviews/refresh";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, GitPullRequest, Clock3 } from "lucide-react";
import { ThemeToggle } from "@/components/neumorphic";
import { ReviewFilters } from "@/components/reviews/filters";
import { requireSession } from "@/lib/auth/session";
import { listWorkspaces } from "@/lib/dal/workspaces";
import { history } from "@/lib/dal/review-history";
import { elapsed, reviewState } from "@/lib/review-engine/status";
import "@/styles/diff.css";
import "@/styles/reviews.css";

type Props = { searchParams: Promise<Record<string, string | undefined>> };
async function List({ searchParams }: Props) {
  await io();
  const viewer = await requireSession();
  const query = await searchParams;
  const memberships = await listWorkspaces(viewer);
  const current = query.workspace
    ? memberships.find((m) => m.workspace.id === query.workspace)
    : memberships[0];
  if (!current) notFound();
  const { id, name } = current.workspace;
  const result = await history(viewer, id, query);
  const { page, next, rows, status, severity, category } = result;
  const reset = "/reviews?workspace=" + id;
  const link = (n: number) =>
    reset +
    "&" +
    new URLSearchParams({
      page: String(n),
      status: status ?? "",
      severity: severity ?? "",
      category: category ?? "",
    });
  return (
    <main className="diff-page">
      <nav className="nm-between">
        <a className="nm-row" href={"/repositories?workspace=" + id}>
          <ArrowLeft size={18} />
          Repositories
        </a>
        <ThemeToggle />
      </nav>
      <section className="nm-flat">
        <div className="diff-repo">{name}</div>
        <div className="nm-between">
          <h1>Review history</h1>
          <ReviewRefresh
            active={rows.some(
              (r) =>
                ["QUEUED", "RUNNING", "PROCESSING"].includes(reviewState(r)) ||
                ["PENDING", "SENDING"].includes(r.publishStatus ?? ""),
            )}
          />
        </div>
        <ReviewFilters
          workspace={id}
          status={status}
          severity={severity}
          category={category}
          reset={reset}
        />
        {rows.map((r) => {
          const repo = r.repository.fullName;
          const github = "https://github.com/" + repo;
          const state = reviewState(r);
          return (
            <article className="review-row" key={r.id}>
              <GitPullRequest size={19} />
              <div>
                <a
                  className="review-title"
                  href={
                    "/reviews/" +
                    r.id +
                    (severity || category
                      ? "?" +
                        new URLSearchParams({
                          severity: severity ?? "",
                          category: category ?? "",
                        })
                      : "")
                  }
                >
                  {r.pullRequest.title}
                </a>
                <div className="review-links">
                  <a
                    href={github + "/pull/" + r.pullRequest.number}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {repo} #{r.pullRequest.number} <ArrowUpRight size={13} />
                  </a>
                  <a
                    href={github + "/commit/" + r.headSha}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <code>{r.headSha.slice(0, 8)}</code>
                  </a>
                  <time dateTime={r.createdAt.toISOString()}>
                    {r.createdAt.toISOString().slice(0, 16).replace("T", " ")}{" "}
                    UTC
                  </time>
                  <span>
                    <Clock3 size={13} /> {elapsed(r)}
                  </span>
                </div>
              </div>
              <div className="row-state">
                <span className="activity-state" data-state={state}>
                  {state.toLowerCase()}
                </span>
                <span>
                  {r._count.findings}{" "}
                  {r._count.findings === 1 ? "finding" : "findings"}
                  {r.findings[0] &&
                    " · " + r.findings[0].severity.toLowerCase()}
                </span>
              </div>
            </article>
          );
        })}
        {!rows.length && (
          <p role="status" className="nm-inset diff-message">
            {page > 1 || status || severity || category
              ? "No reviews match this page and filter selection."
              : "No reviews yet. Open a pull request in a review-enabled repository to get started."}
          </p>
        )}
        {(page > 1 || next) && (
          <nav className="nm-between">
            <a href={page > 1 ? link(page - 1) : undefined}>Previous</a>Page{" "}
            {page}
            <a href={next ? link(page + 1) : undefined}>Next</a>
          </nav>
        )}
      </section>
    </main>
  );
}
export default function Reviews(props: Props) {
  return (
    <Suspense
      fallback={
        <p role="status" className="p-8">
          Loading review history…
        </p>
      }
    >
      <List {...props} />
    </Suspense>
  );
}
