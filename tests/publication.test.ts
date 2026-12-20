import "dotenv/config";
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

import { feedbackBody, fingerprint } from "../lib/github/review-body";
test("isolates untrusted Markdown, mentions and forged markers", () => {
  const body = feedbackBody({
    ...finding,
    title: "@team **pwn**",
    description: "\n> [click](https://example.org) <!-- fake -->",
    suggestion: null,
  });
  expect(body).not.toContain("@");
  expect(body).not.toContain("[click]");
  expect(body).not.toContain("Suggested fix");
  expect(body.match(/<!--/g)).toHaveLength(1);
  expect(body).toContain(fingerprint(finding));
});

import {
  githubPublisher,
  AccessRevoked,
  StaleReview,
} from "../lib/github/publish-review";
const target = {
  fullName: "org/repo",
  externalId: "7",
  number: 9,
  repositoryId: BigInt(2),
  pullRequestId: BigInt(3),
  baseSha: "base",
  headSha: "head",
};
test("verifies permission, head and lease before a commit-pinned COMMENT", async () => {
  const installation = { id: 7, permissions: { pull_requests: "write" } };
  const pr = {
    id: 3,
    state: "open",
    base: { repo: { id: 2 }, sha: "base" },
    head: { sha: "head" },
  };
  const createReview = vi.fn(async () => ({ data: { id: 8 } }));
  const publisher = githubPublisher(
    target,
    { pulls: { get: async () => ({ data: pr }), createReview } } as never,
    {
      apps: { getRepoInstallation: async () => ({ data: installation }) },
    } as never,
  );
  const draft = {
    body: "review",
    comments: [
      { path: "new.ts", line: 4, side: "RIGHT" as const, body: "comment" },
    ],
  };
  const authorize = vi.fn(async () => {});
  installation.permissions.pull_requests = "read";
  await expect(publisher.submit(draft, authorize)).rejects.toThrow(
    AccessRevoked,
  );
  installation.permissions.pull_requests = "write";
  pr.head.sha = "next";
  await expect(publisher.submit(draft, authorize)).rejects.toThrow(StaleReview);
  expect(createReview).not.toHaveBeenCalled();
  pr.head.sha = "head";
  await publisher.submit(draft, authorize);
  expect(authorize).toHaveBeenCalledTimes(1);
  expect(createReview).toHaveBeenCalledWith(
    expect.objectContaining({ ...draft, event: "COMMENT", commit_id: "head" }),
  );
});
