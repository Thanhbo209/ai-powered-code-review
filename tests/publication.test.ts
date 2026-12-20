import "dotenv/config";
import { summarize } from "../lib/review-engine/summary";
import { analyze } from "../lib/review-engine/chunks";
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

import { publishNext } from "../worker/publication";
import { setupPR } from "./pr-fixture";
import { prisma } from "../lib/prisma";
import { env } from "../lib/env";

async function setupPublication() {
  const fixture = await setupPR();
  vi.stubEnv("GITHUB_WEBHOOK_SECRET", "test");
  await fixture.send("publish");
  const { id } = await prisma.review.findFirstOrThrow({
    where: { repositoryId: fixture.repo.id },
  });
  const { head, base } = fixture.payload.pull_request;
  const snapshot = {
    headSha: head.sha,
    baseSha: base.sha,
    totalFiles: 1,
    totals: { title: "Check user name", additions: 1, deletions: 0 },
    files: [
      {
        filename: "new.ts",
        status: "modified",
        additions: 1,
        deletions: 0,
        patch: "@@ -3 +3,2 @@\n same\n+return user.name;",
      },
    ],
  };
  await prisma.review.update({
    where: { id },
    data: {
      status: "COMPLETED",
      jobStatus: "COMPLETED",
      completedAt: new Date(),
      publishStatus: "PENDING",
      publishAfter: new Date(0),
      diffCoverage: { baseSha: base.sha, headSha: head.sha },
      changeSummary: summarize(snapshot, analyze(snapshot).coverage),
      findings: { create: finding },
    },
  });
  const previous = env.GITHUB_PUBLISH_REVIEWS;
  env.GITHUB_PUBLISH_REVIEWS = true;
  return {
    id,
    read: () =>
      prisma.review.findUniqueOrThrow({
        where: { id },
        include: { findings: true },
      }),
    cleanup: async () => {
      env.GITHUB_PUBLISH_REVIEWS = previous;
      vi.unstubAllEnvs();
      await fixture.cleanup();
    },
  };
}

test("concurrent dispatch and lost responses reconcile one review without resending", async () => {
  const { id, read, cleanup } = await setupPublication();
  try {
    const receipt = {
      id: "11",
      body: "",
      ids: new Map([[fingerprint(finding), "12"]]),
    };
    const remote = {
      find: vi.fn().mockResolvedValue(null),
      prepare: vi.fn().mockResolvedValue({ comments: [], body: "" }),
      submit: vi.fn(async (_draft: unknown, authorize: () => Promise<void>) => {
        await authorize();
        throw Error("lost response");
      }),
    };
    const run = () => publishNext(() => remote, id);
    await Promise.all([run(), run()]);
    expect((await read()).publishStatus).toBe("SENDING");
    for (const value of [null, receipt]) {
      remote.find.mockResolvedValue(value);
      await prisma.review.update({
        where: { id },
        data: { publishAfter: new Date(0) },
      });
      await run();
    }
    await run();
    expect(remote.submit).toHaveBeenCalledTimes(1);
    expect(await read()).toMatchObject({
      publishStatus: "PUBLISHED",
      githubReviewId: "11",
      findings: [{ githubCommentId: "12", fingerprint: fingerprint(finding) }],
    });
  } finally {
    await cleanup();
  }
});
test("outdated findings remain available internally without a GitHub write", async () => {
  const { id, read, cleanup } = await setupPublication();
  try {
    const row = await read();
    await prisma.pullRequest.update({
      where: { id: row.pullRequestId },
      data: { headSha: "c".repeat(40) },
    });
    const factory = vi.fn();
    await publishNext(factory, id);
    expect(factory).not.toHaveBeenCalled();
    expect(await read()).toMatchObject({
      publishStatus: "STALE",
      status: "COMPLETED",
      findings: [finding],
    });
  } finally {
    await cleanup();
  }
});

test.each([false, true])(
  "maps a real hunk through the publisher and reconciles a simulated receipt (anchor rejected %s)",
  async (rejectAnchor) => {
    const { id, read, cleanup } = await setupPublication();
    try {
      vi.stubEnv("GITHUB_APP_ID", "1");
      vi.stubEnv("GITHUB_APP_SLUG", "sample");
      vi.stubEnv("GITHUB_PRIVATE_KEY", "test");
      const user = { login: "sample[bot]" };
      const reviews: unknown[] = [];
      const comments: unknown[] = [];
      const listReviews = vi.fn();
      const createReview = vi.fn(
        async (payload: {
          commit_id: string;
          body: string;
          comments?: { body: string }[];
        }) => {
          if (rejectAnchor && payload.comments)
            throw {
              status: 422,
              response: { data: { errors: ["Line must be part of the diff"] } },
            };
          reviews.push({
            user,
            id: 90,
            state: "COMMENTED",
            commit_id: payload.commit_id,
            body: payload.body,
          });
          if (payload.comments)
            comments.push({ user, id: 91, body: payload.comments[0].body });
          return { data: { id: 90 } };
        },
      );
      await publishNext(
        (t) =>
          githubPublisher(
            t,
            {
              paginate: async (fn: unknown) =>
                fn === listReviews ? reviews : comments,
              pulls: {
                listReviews,
                listCommentsForReview: vi.fn(),
                createReview,
                get: async () => ({
                  data: {
                    id: Number(t.pullRequestId),
                    state: "open",
                    base: {
                      sha: t.baseSha,
                      repo: { id: Number(t.repositoryId) },
                    },
                    head: { sha: t.headSha },
                    changed_files: 1,
                  },
                }),
                listFiles: async () => ({
                  data: [
                    {
                      filename: "new.ts",
                      status: "modified",
                      additions: 1,
                      deletions: 0,
                      patch: "@@ -3 +3,2 @@\n same\n+return user.name;",
                    },
                  ],
                }),
              },
            } as never,
            {
              apps: {
                getRepoInstallation: async () => ({
                  data: {
                    id: Number(t.externalId),
                    permissions: { pull_requests: "write" },
                  },
                }),
              },
            } as never,
          ),
        id,
      );
      expect(reviews).toHaveLength(1);
      for (const [request] of createReview.mock.calls) {
        expect(request.body).toContain("Check user name");
        expect(request.body).toContain("+1 / −0");
        expect(request.body).toContain("Suggested tests");
      }
      expect(createReview.mock.calls[0][0]).toMatchObject({
        event: "COMMENT",
        comments: [{ path: "new.ts", line: 4, side: "RIGHT" }],
      });
      if (rejectAnchor)
        expect(createReview.mock.calls[1][0].body).toContain(
          fingerprint(finding),
        );
      expect(await read()).toMatchObject({
        publishStatus: "PUBLISHED",
        githubReviewId: "90",
        findings: [{ githubCommentId: rejectAnchor ? null : "91" }],
      });
    } finally {
      await cleanup();
    }
  },
);
