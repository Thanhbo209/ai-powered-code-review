import { env } from "../lib/env";
import type { ReviewTarget } from "../lib/github/client";
import { fetchSnapshot } from "../lib/github/pull-requests";
import { analyze } from "../lib/review-engine/chunks";

export async function inspectDiff(target: ReviewTarget, signal: AbortSignal) {
  const snapshot = await fetchSnapshot(target, signal);
  if (!snapshot) return false;
  const { coverage } = analyze(snapshot, env.REVIEW_IGNORE_PATHS);
  signal.throwIfAborted();
  return coverage;
}
