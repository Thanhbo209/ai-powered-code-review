import "server-only";
import { appClient, currentPull, numericId, type ReviewTarget } from "./client";

export type ChangedFile = {
  sha?: string | null;
  filename: string;
  previous_filename?: string;
  status: string;
  additions: number;
  deletions: number;
  patch?: string;
  omitted?: "too-large";
};
export type Snapshot = {
  totals?: { additions: number; deletions: number; title: string };
  metadata?: Record<string, string | number | null>;
  baseSha: string;
  headSha: string;
  totalFiles: number;
  files: ChangedFile[];
};

// listFiles accepts a PR number only. Discard the whole read if its revision moves.
export async function fetchSnapshot(
  target: ReviewTarget,
  signal: AbortSignal,
  client = appClient(numericId(target.externalId)),
  mode: "review" | "inspect" = "review",
): Promise<Snapshot | null> {
  const start = await currentPull(target, signal, client, mode);
  if (!start) return null;
  const [owner, repo] = target.fullName.split("/");
  const files: ChangedFile[] = [];
  const seen = new Set<string>();
  let remaining = 2_000_000;
  const limit = Math.min(start.changed_files, 3000);
  for (let page = 1; page <= Math.ceil(limit / 100); page++) {
    signal.throwIfAborted();
    const { data } = await client.pulls.listFiles({
      owner,
      repo,
      pull_number: target.number,
      per_page: 100,
      page,
      request: { signal },
    });
    for (const {
      sha,
      filename,
      previous_filename,
      status,
      additions,
      deletions,
      patch,
    } of data) {
      if (seen.has(filename)) continue;
      seen.add(filename);
      const bytes = Buffer.byteLength(patch ?? "");
      const omit = bytes > Math.min(remaining, 200_000);
      if (!omit) remaining -= bytes;
      files.push({
        sha,
        filename,
        previous_filename,
        status,
        additions,
        deletions,
        ...(omit ? { omitted: "too-large" as const } : { patch }),
      });
    }
    if (data.length < 100) break;
  }
  const end = await currentPull(target, signal, client, mode);
  if (!end || end.changed_files !== start.changed_files) return null;
  return {
    totals: {
      additions: end.additions,
      deletions: end.deletions,
      title: end.title,
    },
    metadata:
      mode === "inspect"
        ? {
            Author: end.user?.login,
            State: end.merged ? "Merged" : end.draft ? "Draft" : end.state,
            "Head branch": end.head.label,
            "Base branch": end.base.label,
            Commits: end.commits,
            Additions: end.additions,
            Deletions: end.deletions,
            Comments: end.comments,
            "Review comments": end.review_comments,
            Opened: end.created_at,
            Updated: end.updated_at,
            Closed: end.closed_at,
            Merged: end.merged_at,
            "Merged by": end.merged_by?.login ?? null,
            Labels: end.labels.map((l) => l.name).join(", "),
            Assignees: end.assignees?.map((u) => u.login).join(", ") ?? null,
            "Requested reviewers":
              end.requested_reviewers?.map((u) => u.login).join(", ") ?? null,
            Milestone: end.milestone?.title ?? null,
            Description: end.body,
          }
        : undefined,
    baseSha: target.baseSha,
    headSha: target.headSha,
    totalFiles: start.changed_files,
    files,
  };
}
