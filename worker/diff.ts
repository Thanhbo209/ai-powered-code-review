import { env } from "../lib/env";
import { summarize } from "../lib/review-engine/summary";
import type { ReviewTarget } from "../lib/github/client";
import { fetchSnapshot } from "../lib/github/pull-requests";
import { analyze } from "../lib/review-engine/chunks";
import { localModel, modelName } from "../lib/ai/provider";
import { reviewBugs } from "../lib/review-engine/reviewers/bug";
import { isCurrentPull } from "../lib/github/client";

export async function inspectDiff(
  target: ReviewTarget,
  signal: AbortSignal,
  renew?: () => Promise<void>,
) {
  const snapshot = await fetchSnapshot(
    target,
    AbortSignal.any([signal, AbortSignal.timeout(45000)]),
  );
  if (!snapshot) return false;
  const { coverage, chunks } = analyze(snapshot, env.REVIEW_IGNORE_PATHS);
  signal.throwIfAborted();
  const model = localModel();
  if (!model) return { coverage, changeSummary: summarize(snapshot, coverage) };
  const { ai, ...report } = await reviewBugs(chunks, model, signal, renew);
  if (
    !(await isCurrentPull(
      target,
      AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    ))
  )
    return false;
  return {
    coverage: { ...coverage, ai },
    changeSummary: summarize(snapshot, { ...coverage, ai }),
    model: modelName,
    ...report,
  };
}
