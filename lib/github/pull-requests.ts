import "server-only";
import { appClient, currentPull, numericId, type ReviewTarget } from "./client";

export type ChangedFile = {
  filename: string;
  previous_filename?: string;
  status: string;
  additions: number;
  deletions: number;
  patch?: string;
  omitted?: "too-large";
};
export type Snapshot = {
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
): Promise<Snapshot | null> {
  const start = await currentPull(target, signal, client);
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
  const end = await currentPull(target, signal, client);
  if (!end || end.changed_files !== start.changed_files) return null;
  return {
    baseSha: target.baseSha,
    headSha: target.headSha,
    totalFiles: start.changed_files,
    files,
  };
}
