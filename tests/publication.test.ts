import { expect, test, vi } from "vitest";
import {
  anchorFor,
  type Feedback,
} from "../lib/review-engine/validate-findings";
import { parsePatch } from "../lib/review-engine/diff";
vi.mock("server-only", () => ({}));
export const finding: Feedback = {
  filePath: "new.ts",
  startLine: 4,
  endLine: 4,
  severity: "HIGH",
  category: "null-handling",
  title: "Null dereference",
  description: "A missing user causes a runtime error.",
  evidence: "return user.name;",
  suggestion: "Check user before reading name.",
};
const parsed = parsePatch({
  filename: "new.ts",
  previous_filename: "old.ts",
  status: "renamed",
  patch: "@@ -3,2 +3,3 @@\n same\n-old\n+return user.name;\n+next();",
  additions: 2,
  deletions: 1,
});
if (!("hunks" in parsed)) throw Error("Invalid fixture");
const hunks = parsed.hunks;
test("anchors only exact additions and contiguous ranges in the current file", () => {
  expect(anchorFor(finding, hunks)).toEqual({
    path: "new.ts",
    line: 4,
    side: "RIGHT",
  });
  expect(anchorFor({ ...finding, endLine: 5 }, hunks)).toMatchObject({
    start_line: 4,
    start_side: "RIGHT",
    line: 5,
  });
  for (const change of [
    { startLine: 3 },
    { endLine: 6 },
    { filePath: "old.ts" },
    { evidence: "other" },
  ])
    expect(anchorFor({ ...finding, ...change }, hunks)).toBeNull();
});
