import type { Snapshot } from "../github/pull-requests";
import { extract } from "./coverage";
import type { Hunk } from "./diff";

// UTF-8 byte count bounds byte-level BPE tokens without choosing a provider.
// Budget the exact JSON array including repeated paths, headers and separators.
const size = (value: unknown) => Buffer.byteLength(JSON.stringify(value));

export function analyze(
  snapshot: Snapshot,
  ignore: string[] = [],
  budget = 8192,
) {
  if (!Number.isSafeInteger(budget) || budget < 2)
    throw new RangeError("Invalid chunk budget");
  const { coverage, hunks } = extract(snapshot, ignore);
  const chunks: Hunk[][] = [];
  const oversized = new Set<string>();
  let chunk: Hunk[] = [];
  let used = 2;
  for (const hunk of hunks) {
    if (chunk[0]?.path !== hunk.path) {
      chunk = [];
      used = 2;
    }
    const empty = { ...hunk, lines: [] };
    const overhead = size(empty);
    let fragment: Hunk | undefined;
    for (const line of hunk.lines) {
      const bytes = size(line);
      if (2 + overhead + bytes > budget) {
        oversized.add(hunk.path);
        fragment = undefined;
        continue;
      }
      const extra = fragment ? 1 : overhead + Number(chunk.length > 0);
      if (used + extra + bytes > budget) {
        chunk = [];
        used = 2;
        fragment = undefined;
      }
      if (!fragment) {
        if (!chunk.length) chunks.push(chunk);
        used += overhead + Number(chunk.length > 0);
        fragment = { ...hunk, lines: [] };
        chunk.push(fragment);
      } else used++;
      fragment.lines.push(line);
      used += bytes;
    }
  }
  for (const path of oversized)
    coverage.skipped.push({ path, reason: "line-too-large" });
  // Do not send a file with holes in its context.
  const complete = chunks.filter((group) => !oversized.has(group[0].path));
  return {
    chunks: complete,
    coverage: {
      ...coverage,
      partial: coverage.partial || oversized.size > 0,
      chunkCount: complete.length,
      includedFiles: new Set(complete.map((group) => group[0].path)).size,
    },
  };
}
