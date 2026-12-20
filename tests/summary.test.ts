import { expect, test } from "vitest";
import { changes } from "../lib/review-engine/changes";
import { analyze } from "../lib/review-engine/chunks";

const snapshot = {
  headSha: "head",
  baseSha: "base",
  totalFiles: 3,
  totals: { title: "Update sessions", additions: 120, deletions: 20 },
  files: [
    {
      filename: "lib/auth/session.ts",
      status: "modified",
      additions: 1,
      deletions: 0,
      patch: "@@ -0,0 +1 @@\n+check()",
    },
    {
      filename: "private/skip.ts",
      status: "added",
      additions: 4,
      deletions: 0,
    },
  ],
};
const { coverage } = analyze(snapshot, ["private/**"]);
test("uses GitHub totals despite exclusions and incomplete file lists", () => {
  const result = changes(snapshot, coverage);
  expect(result).toMatchObject({
    totalFiles: 3,
    additions: 120,
    deletions: 20,
    unlisted: 1,
    exclusions: [{ path: "private/skip.ts", reason: "ignored" }],
  });
  expect(result.components).toContainEqual({
    name: "Access & data",
    files: 1,
    additions: 1,
    deletions: 0,
  });
  expect(
    changes({ ...snapshot, totals: undefined }, coverage).additions,
  ).toBeNull();
});
