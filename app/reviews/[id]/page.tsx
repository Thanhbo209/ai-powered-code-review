import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible";
import { SummaryPanel } from "@/components/reviews/summary";
import { ReviewFilters } from "@/components/reviews/filters";
import { filters } from "@/lib/dal/review-history";
import { fileLink } from "@/lib/review-engine/status";
import { rerunReview } from "@/actions/reviews";
import "@/styles/reviews.css";
import { ReviewOverview } from "@/components/reviews/review-overview";
import { Suspense } from "react";
import { ReviewRefresh } from "@/components/reviews/refresh";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  GitPullRequest,
  ChevronDown,
  GitCommitHorizontal,
} from "lucide-react";
import { ThemeToggle } from "@/components/neumorphic";
import { DiffExplorer } from "@/components/reviews/diff-explorer";
import { requireSession } from "@/lib/auth/session";
import { reviewDetail } from "@/lib/dal/review-detail";
import "@/styles/diff.css";

type Props = {
  searchParams: Promise<Record<string, string | undefined>>;
  params: Promise<{ id: string }>;
};
async function Detail({ params, searchParams }: Props) {
  await io();
  const viewer = await requireSession();
  const { id } = await params;
  const data = await reviewDetail(viewer, id);
  if (!data) notFound();
  const {
    workspaceId,
    repo,
    number,
    title,
    details,
    saved,
    diff,
    unavailable,
  } = data;
  const query = await searchParams;
  const { severity, category } = filters.parse(query);
  const findings = data.findings.filter(
    (f) =>
      (!severity || f.severity === severity) &&
      (!category || f.category === category),
  );
  const github = "https://github.com/" + repo + "/pull/" + number;
  return (
    <main className="diff-page">
      <nav className="nm-between">
        <a href={"/reviews?workspace=" + workspaceId} className="nm-row">
          <ArrowLeft size={18} />
          Reviews
        </a>
        <div className="nm-row">
          {diff && (
            <a className="jump-diff" href="#files">
              View files ↓
            </a>
          )}
          <ThemeToggle />
          <a
            className="nm-button"
            href={github}
            target="_blank"
            rel="noreferrer"
          >
            GitHub <ArrowUpRight size={16} />
          </a>
        </div>
      </nav>
      {query.notice === "queued" && data.state === "QUEUED" && (
        <p role="status">Re-review queued.</p>
      )}
      {query.notice === "unavailable" && (
        <p role="alert" className="diff-warning">
          Unable to queue a review. Check access, repository settings and the
          current PR revision.
        </p>
      )}
      <section className="nm-flat diff-summary">
        <div className="nm-row diff-repo">
          <GitPullRequest size={19} />
          {repo} #{number}
        </div>
        <div className="nm-between">
          <h1>{title}</h1>
          <ReviewRefresh
            active={
              ["QUEUED", "RUNNING", "PROCESSING"].includes(data.state) ||
              ["PENDING", "SENDING"].includes(details.Publication ?? "")
            }
          />
        </div>
        {data.repeated && details.Model && data.state !== "COMPLETED" && (
          <p role="status">
            Showing the previous analysis until the new review completes.
          </p>
        )}
        <div className="nm-row diff-tags">
          <span
            className="activity-state"
            data-state={details["Review status"]}
          >
            {data.state.toLowerCase()} · {data.elapsed}
          </span>
          <span className="nm-row">
            <GitCommitHorizontal size={17} />
            <code>
              {details["Base SHA"]?.slice(0, 8)} →{" "}
              <a
                className="underline"
                href={
                  "https://github.com/" +
                  repo +
                  "/commit/" +
                  details["Head SHA"]
                }
              >
                {details["Head SHA"].slice(0, 8)}
              </a>
            </code>
          </span>
          {details["Worker status"] && (
            <span>Worker · {details["Worker status"].toLowerCase()}</span>
          )}
        </div>
        {data.canRerun && (
          <form action={rerunReview.bind(null, id)}>
            <Button variant="plain" type="submit" className="nm-button">
              Re-review commit
            </Button>
          </form>
        )}
        {details.Error && (
          <p role="alert" className="diff-warning">
            {details.Error}
          </p>
        )}
        <ReviewOverview details={details} />
        {saved && (
          <Collapsible defaultOpen={!diff}>
            <CollapsibleTrigger>
              Saved worker coverage · {saved.partial ? "Partial" : "Complete"}{" "}
              <ChevronDown size={16} />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <p>
                {saved.includedFiles} of {saved.totalFiles} files included ·{" "}
                {saved.chunkCount} chunks · {saved.unlisted} unlisted
              </p>
              {saved.skipped.map((f) => (
                <p key={f.path}>
                  {f.path} · {f.reason.replaceAll("-", " ")}
                </p>
              ))}
            </CollapsibleContent>
          </Collapsible>
        )}
      </section>
      {data.changeSummary && <SummaryPanel summary={data.changeSummary} />}
      {(details.Model || data.findings.length > 0) && (
        <section className="nm-flat">
          <h2>Potential bugs · {data.findings.length}</h2>
          {details.Publication && (
            <p className="nm-row">
              <strong>
                GitHub review · {details.Publication.toLowerCase()}
              </strong>
              {details["GitHub review ID"] && (
                <a
                  className="underline"
                  href={
                    github + "#pullrequestreview-" + details["GitHub review ID"]
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  View on GitHub
                </a>
              )}
            </p>
          )}
          {details["Publication error"] && (
            <p role="status" className="diff-warning">
              {details["Publication error"]}
            </p>
          )}
          <p>
            {details.Model} · {details.Summary}
          </p>
          {saved?.ai && (
            <Collapsible>
              <CollapsibleTrigger>
                <ChevronDown size={16} />
                AI coverage · {saved.ai.files.length} files checked
              </CollapsibleTrigger>
              <CollapsibleContent>
                {saved.ai.files.map(({ path, count }) => (
                  <p key={path} className="nm-between">
                    <code>{path}</code>
                    <span>
                      {count} {count === 1 ? "chunk" : "chunks"}
                    </span>
                  </p>
                ))}
                {saved.ai.skipped.map(({ path, reason }, i) => (
                  <p key={i} className="nm-between diff-warning">
                    <code>{path}</code>
                    <span>Skipped · {reason}</span>
                  </p>
                ))}
              </CollapsibleContent>
            </Collapsible>
          )}
          {data.findings.length > 0 && (
            <ReviewFilters
              severity={severity}
              category={category}
              reset={"/reviews/" + id}
            />
          )}
          {!findings.length && (
            <p>
              {data.findings.length
                ? "No findings match these filters."
                : "No validated findings for this review."}
            </p>
          )}
          {findings.map((f) => (
            <Collapsible key={f.id} defaultOpen>
              <CollapsibleTrigger>
                <ChevronDown size={16} />
                {f.severity} · {f.title}
              </CollapsibleTrigger>
              <CollapsibleContent>
                <p>
                  {f.category} ·{" "}
                  <a
                    className="underline"
                    href={fileLink(
                      repo,
                      details["Head SHA"],
                      f.filePath,
                      f.startLine,
                      f.endLine,
                    )}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {f.filePath}
                    {f.startLine && " · Line " + f.startLine}
                  </a>{" "}
                  {f.confidence !== null &&
                    " · Heuristic confidence " +
                      Math.round(f.confidence * 100) +
                      "%"}
                </p>
                <pre className="my-3 overflow-auto rounded-xl bg-black/10 p-3">
                  <code>{f.evidence}</code>
                </pre>
                <div>{f.description}</div>
                {f.githubCommentId ? (
                  <a
                    className="underline"
                    href={github + "#discussion_r" + f.githubCommentId}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View inline comment
                  </a>
                ) : (
                  details.Publication === "PUBLISHED" &&
                  !data.repeated && (
                    <p>Included in the GitHub review summary.</p>
                  )
                )}
                <p>
                  <strong>Suggested fix</strong> · {f.suggestion}
                </p>
              </CollapsibleContent>
            </Collapsible>
          ))}
        </section>
      )}
      {diff ? (
        <DiffExplorer {...diff} key={id} />
      ) : (
        <p role="status" className="nm-inset diff-message">
          {unavailable}
        </p>
      )}
    </main>
  );
}
export default function Page(props: Props) {
  return (
    <Suspense
      fallback={
        <p className="p-8" role="status">
          Checking access and loading file changes…
        </p>
      }
    >
      <Detail {...props} />
    </Suspense>
  );
}
