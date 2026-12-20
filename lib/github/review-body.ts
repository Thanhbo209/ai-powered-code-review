import { createHash } from "node:crypto";
import type { ChangeSummary } from "../review-engine/summary";

export function summaryBody(s: ChangeSummary) {
  const list = (values: string[]) => values.map((v) => plain(v)).join(" ");
  const lines =
    s.additions === null || s.deletions === null
      ? "line totals unavailable"
      : "+" + s.additions + " / −" + s.deletions;
  return [
    "### Changes · " + s.headSha.slice(0, 8),
    "**PR intent** — " + plain(s.intent),
    "**Observed** — " +
      s.totalFiles +
      " changed files · " +
      lines +
      ". " +
      list(s.behavior),
    "**Components** — " +
      (s.components
        .slice(0, 8)
        .map((c) => plain(c.name) + " (" + c.files + ")")
        .join(", ") || "None listed"),
    s.risks.length && "**Inferred risks** — " + list(s.risks),
    "**Suggested tests** — " + list(s.tests),
    "**Coverage** — " +
      (list(s.limitations) ||
        "No recorded exclusions. Correctness is not guaranteed."),
  ]
    .filter(Boolean)
    .join("\n\n");
}
import type { Feedback } from "../review-engine/validate-findings";

export function fingerprint(f: Feedback) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        f.filePath,
        f.startLine,
        f.endLine,
        f.category,
        f.evidence,
      ]),
    )
    .digest("hex");
}
export function marker(id: string) {
  return "<!-- ai-review:" + id + " -->";
}

// Never interpolate repository or model text as trusted Markdown.
function plain(text: string, limit = 300) {
  const clean = text
    .replace(/[\p{Cc}\p{Cf}\s]+/gu, " ")
    .trim()
    .replaceAll("@", "＠");
  return (clean.length > limit ? clean.slice(0, limit) + "…" : clean).replace(
    /([!-/:-?[-`{-~])/g,
    "\\$1",
  );
}

export function feedbackBody(f: Feedback) {
  return [
    "**" + plain(f.severity) + " · " + plain(f.title, 120) + "**",
    "**Impact** — " + plain(f.description),
    f.evidence && "**Evidence** — " + plain(f.evidence, 240),
    f.suggestion && "**Suggested fix** — " + plain(f.suggestion),
    marker(fingerprint(f)),
  ]
    .filter(Boolean)
    .join("\n\n");
}
export function summaryEntry(f: Feedback) {
  return (
    "**" +
    plain(f.filePath, 200) +
    (f.startLine ? " · line " + f.startLine : "") +
    "**\n\n" +
    feedbackBody(f)
  );
}
