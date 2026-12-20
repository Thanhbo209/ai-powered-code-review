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

import { summarize, summarySchema } from "../lib/review-engine/summary";
test("separates intent, observed declarations, risk hypotheses and coverage limits", () => {
  const result = summarize(
    {
      ...snapshot,
      files: [
        {
          ...snapshot.files[0],
          patch: "@@ -0,0 +1 @@\n+export function verifySession() {}",
        },
        snapshot.files[1],
      ],
    },
    coverage,
  );
  expect(result.intent).toBe("Update sessions");
  expect(result.behavior).toEqual(["Added declaration for verifySession."]);
  expect(result.risks[0]).toContain("may");
  expect(result.tests[0]).toContain("workspace");
  expect(result.limitations).toHaveLength(3);
  for (const key of [
    "intent",
    "behavior",
    "components",
    "risks",
    "tests",
    "limitations",
  ])
    expect(summarySchema.safeParse({ ...result, [key]: null }).success).toBe(
      false,
    );
});

import { summaryBody } from "../lib/github/review-body";
import { fileLink, elapsed } from "../lib/review-engine/status";
test("escapes PR text, preserves revision links and times a fresh attempt", () => {
  const change = summarize(
    { ...snapshot, totals: { ...snapshot.totals, title: "@team **review**" } },
    coverage,
  );
  const body = summaryBody(change);
  expect(body).not.toContain("@team");
  expect(body).not.toContain("**review**");
  expect(body).toContain("+120 / −20");
  expect(body).toContain("Inferred risks");
  expect(fileLink("org/project", "abcdef", "src/a #b.ts", 4, 5)).toBe(
    "https://github.com/org/project/blob/abcdef/src/a%20%23b.ts#L4-L5",
  );
  expect(
    elapsed({
      createdAt: new Date(0),
      requestedAt: new Date(60000),
      completedAt: new Date(125000),
      updatedAt: new Date(140000),
      status: "COMPLETED",
      jobStatus: "COMPLETED",
    }),
  ).toBe("1m 5s");
});
