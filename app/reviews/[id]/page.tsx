import { ReviewOverview } from "@/components/reviews/review-overview";
import { Suspense } from "react";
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

type Props = { params: Promise<{ id: string }> };
async function Detail({ params }: Props) {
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
  const github = "https://github.com/" + repo + "/pull/" + number;
  return (
    <main className="diff-page">
      <nav className="nm-between">
        <a href={"/repositories?workspace=" + workspaceId} className="nm-row">
          <ArrowLeft size={18} />
          Repositories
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
      <section className="nm-flat diff-summary">
        <div className="nm-row diff-repo">
          <GitPullRequest size={19} />
          {repo} #{number}
        </div>
        <h1>{title}</h1>
        <div className="nm-row diff-tags">
          <span
            className="activity-state"
            data-state={details["Review status"]}
          >
            {details["Review status"].toLowerCase()} review
          </span>
          <span className="nm-row">
            <GitCommitHorizontal size={17} />
            <code>
              {details["Base SHA"]?.slice(0, 8)} →{" "}
              {details["Head SHA"].slice(0, 8)}
            </code>
          </span>
          {details["Worker status"] && (
            <span>Worker · {details["Worker status"].toLowerCase()}</span>
          )}
        </div>
        <ReviewOverview details={details} />
        {saved && (
          <details open={!diff}>
            <summary>
              Saved worker coverage · {saved.partial ? "Partial" : "Complete"}{" "}
              <ChevronDown size={16} />
            </summary>
            <p>
              {saved.includedFiles} of {saved.totalFiles} files included ·{" "}
              {saved.chunkCount} chunks · {saved.unlisted} unlisted
            </p>
            {saved.skipped.map((f) => (
              <p key={f.path}>
                {f.path} · {f.reason.replaceAll("-", " ")}
              </p>
            ))}
          </details>
        )}
      </section>
      {details.Model && (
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
            <details>
              <summary>
                <ChevronDown size={16} />
                AI coverage · {saved.ai.files.length} files checked
              </summary>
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
            </details>
          )}
          {data.findings.map((f) => (
            <details key={f.id} open>
              <summary>
                <ChevronDown size={16} />
                {f.severity} · {f.title}
              </summary>
              <p>
                {f.category} · {f.filePath} · Line {f.startLine}{" "}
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
                details.Publication === "PUBLISHED" && (
                  <p>Included in the GitHub review summary.</p>
                )
              )}
              <p>
                <strong>Suggested fix</strong> · {f.suggestion}
              </p>
            </details>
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
