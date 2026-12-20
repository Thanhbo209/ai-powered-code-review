import type { ChangedFile } from "../github/pull-requests";

export type DiffLine = {
  kind: "addition" | "deletion" | "context";
  oldLine: number | null;
  newLine: number | null;
  content: string;
};
export type Hunk = {
  path: string;
  previousPath?: string;
  header: string;
  lines: DiffLine[];
};

export function rightAnchor(hunk: Hunk, line: DiffLine) {
  return line.kind === "addition" &&
    line.newLine !== null &&
    hunk.lines.includes(line)
    ? { path: hunk.path, side: "RIGHT" as const, line: line.newLine }
    : null;
}

type Parsed =
  | { hunks: Hunk[] }
  | {
      reason: "binary" | "missing" | "truncated" | "too-large" | "rename-only";
    };
const invalid = { reason: "truncated" } as const;
export function parsePatch(file: ChangedFile): Parsed {
  const { patch, filename: path, previous_filename: previousPath } = file;
  if (file.omitted) return { reason: file.omitted };
  if (!patch)
    return {
      reason:
        file.status === "renamed" && !file.additions && !file.deletions
          ? "rename-only"
          : "missing",
    };
  if (
    /^(Binary files .* differ|GIT binary patch)/.test(patch) ||
    patch.includes("\0")
  )
    return { reason: "binary" };
  if (Buffer.byteLength(patch) > 200_000) return { reason: "too-large" };
  const hunks: Hunk[] = [];
  let old = 0,
    next = 0,
    left = 0,
    right = 0,
    added = 0,
    removed = 0;
  const rows = patch.replace(/\r\n/g, "\n").split("\n");
  if (rows.at(-1) === "") rows.pop();
  for (const row of rows) {
    if (row.startsWith("@@")) {
      const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@.*$/.exec(row);
      if (!m || left || right) return invalid;
      const a = Number(m[1]),
        b = Number(m[3]);
      left = Number(m[2] ?? 1);
      right = Number(m[4] ?? 1);
      if (
        ![a, b, a + left, b + right].every(Number.isSafeInteger) ||
        a < old ||
        b < next ||
        (!a && left) ||
        (!b && right)
      )
        return invalid;
      old = a;
      next = b;
      hunks.push({ path, previousPath, header: row, lines: [] });
      continue;
    }
    const h = hunks.at(-1);
    if (!h) return invalid;
    if (row === "\\ No newline at end of file" && h.lines.length) continue;
    const prefix = row[0];
    if (prefix !== "+" && prefix !== "-" && prefix !== " ") return invalid;
    const plus = prefix === "+",
      minus = prefix === "-";
    if ((!plus && --left < 0) || (!minus && --right < 0)) return invalid;
    if (plus) added++;
    if (minus) removed++;
    h.lines.push({
      kind: plus ? "addition" : minus ? "deletion" : "context",
      oldLine: plus ? null : old++,
      newLine: minus ? null : next++,
      content: row.slice(1),
    });
  }
  if (
    !hunks.length ||
    left ||
    right ||
    added !== file.additions ||
    removed !== file.deletions
  )
    return invalid;
  return { hunks };
}
