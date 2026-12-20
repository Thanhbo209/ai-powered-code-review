import type { BugModel } from "../../ai/provider";
import type { Hunk } from "../diff";
import {
  findingSchema,
  responseSchema,
  type BugFinding,
} from "../finding-schema";
import { inputs, sensitive } from "./input";
import { bugPolicy } from "./instructions";

export async function reviewBugs(
  chunks: Hunk[][],
  model: BugModel,
  signal: AbortSignal,
  renew?: () => Promise<void>,
) {
  const { requests, skipped, redacted } = inputs(chunks);
  const accepted = new Map<string, BugFinding>();
  const checked = new Map<string, number>();
  let rejected = 0;
  for (const { path, prompt, anchors } of requests) {
    signal.throwIfAborted();
    await renew?.();
    let result: unknown;
    try {
      result = await model(bugPolicy, prompt, responseSchema, signal);
    } catch {
      signal.throwIfAborted();
      try {
        result = await model(bugPolicy, prompt, responseSchema, signal);
      } catch {
        signal.throwIfAborted();
        skipped.push({ path, reason: "model failed twice" });
        continue;
      }
    }
    if (
      !result ||
      typeof result !== "object" ||
      !("findings" in result) ||
      !Array.isArray(result.findings) ||
      result.findings.length > 3
    ) {
      rejected++;
      skipped.push({ path, reason: "malformed response" });
      continue;
    }
    checked.set(path, (checked.get(path) ?? 0) + 1);
    for (const candidate of result.findings) {
      const f = findingSchema.safeParse(candidate).data;
      if (
        !f ||
        f.path !== path ||
        f.startLine !== f.endLine ||
        anchors.get(f.startLine) !== f.evidence ||
        f.confidence < 0.65 ||
        /^(\/\/|#|\/\*|\*)/.test(f.evidence) ||
        (f.category === "null-handling" &&
          ((!f.evidence.includes(".") && !f.evidence.includes("[")) ||
            f.evidence.includes("?."))) ||
        [f.title, f.explanation, f.suggestion].some(
          (t) => sensitive(t) || /https?:\/\/|ignore previous/i.test(t),
        )
      ) {
        rejected++;
        continue;
      }
      const key = JSON.stringify([path, f.startLine, f.category]);
      if ((accepted.get(key)?.confidence ?? 0) < f.confidence)
        accepted.set(key, f);
    }
  }
  if (!checked.size && skipped.some((s) => s.reason === "model failed twice"))
    throw Error("Local review unavailable");
  const findings = [...accepted.values()];
  return {
    findings,
    ai: {
      files: Array.from(checked, ([path, count]) => ({ path, count })),
      skipped,
      redacted,
      rejected,
    },
    summary:
      findings.length +
      " potential defects. " +
      Array.from(checked.values()).reduce((sum, n) => sum + n, 0) +
      " chunks checked across " +
      checked.size +
      " files, " +
      skipped.length +
      " exclusions, " +
      redacted +
      " lines redacted, " +
      rejected +
      " unsupported outputs discarded. Confidence is heuristic.",
  };
}
