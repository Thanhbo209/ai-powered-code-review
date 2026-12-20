import { env } from "../lib/env";
import type { ReviewTarget } from "../lib/github/client";
import { fetchSnapshot } from "../lib/github/pull-requests";
import { analyze } from "../lib/review-engine/chunks";
import { localModel, modelName } from "../lib/ai/provider";
import { reviewBugs } from "../lib/review-engine/reviewers/bug";
import { isCurrentPull } from "../lib/github/client";

export async function inspectDiff(target: ReviewTarget, signal: AbortSignal) {
  const snapshot = await fetchSnapshot(target, signal);
  if (!snapshot) return false;
  const { coverage, chunks } = analyze(snapshot, env.REVIEW_IGNORE_PATHS);
  signal.throwIfAborted();
  const model = localModel();
  if (!model) return coverage;
  const report = await reviewBugs(chunks, model, signal);
  if (!(await isCurrentPull(target, signal))) return false;
  return { coverage, model: modelName, ...report };
}
