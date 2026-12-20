import type { Finding } from "../generated/prisma/client";
import type { Hunk } from "./diff";

export type Feedback = Pick<
  Finding,
  | "filePath"
  | "startLine"
  | "endLine"
  | "title"
  | "description"
  | "evidence"
  | "severity"
  | "category"
  | "suggestion"
>;
export type Anchor = {
  path: string;
  line: number;
  side: "RIGHT";
  start_line?: number;
  start_side?: "RIGHT";
};

// Build anchors from the freshly fetched, unsplit diff. A range must be
// contiguous on the new side within one hunk and include only added lines.
export function anchorFor(f: Feedback, hunks: Hunk[]): Anchor | null {
  const start = f.startLine,
    end = f.endLine ?? start;
  if (!start || !end || start < 1 || end < start || !f.evidence?.trim())
    return null;
  for (const h of hunks) {
    if (h.path !== f.filePath) continue;
    const lines = h.lines.filter(
      (l) => l.newLine !== null && l.newLine >= start && l.newLine <= end,
    );
    if (
      lines.length !== end - start + 1 ||
      !lines.every((l, i) => l.kind === "addition" && l.newLine === start + i)
    )
      continue;
    if (!lines.some((l) => l.content.trim() === f.evidence!.trim())) continue;
    return {
      path: h.path,
      line: end,
      side: "RIGHT",
      ...(start !== end && { start_line: start, start_side: "RIGHT" as const }),
    };
  }
  return null;
}
