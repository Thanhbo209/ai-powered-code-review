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
) {
  const { requests, excluded } = inputs(chunks);
  const accepted = new Map<string, BugFinding>();
  let rejected = 0;
  for (const { path, prompt, anchors } of requests) {
    signal.throwIfAborted();
    const result = await model(bugPolicy, prompt, responseSchema, signal);
    if (
      !result ||
      typeof result !== "object" ||
      !("findings" in result) ||
      !Array.isArray(result.findings) ||
      result.findings.length > 3
    ) {
      rejected++;
      continue;
    }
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
  const findings = [...accepted.values()];
  return {
    findings,
    summary:
      findings.length +
      " potential defects. " +
      requests.length +
      " chunks checked, " +
      excluded +
      " skipped, " +
      rejected +
      " unsupported outputs discarded. Confidence is heuristic.",
  };
}
