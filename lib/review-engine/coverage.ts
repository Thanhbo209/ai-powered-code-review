import { posix } from "node:path";
import type { ChangedFile, Snapshot } from "../github/pull-requests";
import { parsePatch, type Hunk } from "./diff";

function exclusion(file: ChangedFile, ignore: string[]) {
  const path = file.filename;
  if (
    ignore.some(
      (pattern) =>
        posix.matchesGlob(path, pattern) ||
        Boolean(
          file.previous_filename &&
          posix.matchesGlob(file.previous_filename, pattern),
        ),
    )
  )
    return "ignored";
  if (
    /^(package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|Cargo\.lock|composer\.lock|poetry\.lock|Pipfile\.lock|go\.sum|.*\.lock)$/i.test(
      posix.basename(path),
    )
  )
    return "lockfile";
  if (
    /(^|\/)(dist|build|generated|__generated__|node_modules|vendor|\.next)\/|\.(min|generated|g)\.|\.(map|pb\.go)$/i.test(
      path,
    ) ||
    /^\+.*(?:@generated\b|code generated .*do not edit)/im.test(
      file.patch?.slice(0, 1024) ?? "",
    )
  )
    return "generated";
  if (
    /\.(png|jpe?g|ico|webp|gif|pdf|woff2?|ttf|zip|gz|mp[34]|wasm|exe|bin|dll)$/i.test(
      path,
    )
  )
    return "binary";
}

export function extract(snapshot: Snapshot, ignore: string[] = []) {
  const hunks: Hunk[] = [];
  const skipped: { path: string; reason: string }[] = [];
  for (const file of snapshot.files) {
    const path = file.filename;
    const reason = exclusion(file, ignore);
    if (reason) {
      skipped.push({ path, reason });
      continue;
    }
    const parsed = parsePatch(file);
    if ("reason" in parsed) skipped.push({ path, reason: parsed.reason });
    else if (!file.additions)
      skipped.push({ path, reason: "no-right-side-changes" });
    else hunks.push(...parsed.hunks);
  }
  const { baseSha, headSha, totalFiles } = snapshot;
  const unlisted = Math.max(0, totalFiles - snapshot.files.length);
  const coverage = {
    baseSha,
    headSha,
    totalFiles,
    unlisted,
    skipped,
    partial: skipped.length > 0 || snapshot.files.length !== totalFiles,
  };
  return { coverage, hunks };
}
