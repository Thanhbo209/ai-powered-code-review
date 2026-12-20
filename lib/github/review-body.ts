import { createHash } from "node:crypto";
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
