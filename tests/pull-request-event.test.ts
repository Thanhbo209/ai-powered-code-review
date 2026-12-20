import { expect, test } from "vitest";
import { parsePullRequest } from "../lib/github/pull-request-event";

const payload = {
  repository: { id: 8 },
  installation: { id: 10 },
  number: 2,
  pull_request: {
    id: 11,
    title: "test",
    state: "open",
    draft: false,
    updated_at: "2026-01-01T00:00:00Z",
    base: { sha: "a".repeat(40) },
    head: { sha: "b".repeat(40) },
  },
};

test.each(["opened", "reopened", "synchronize", "ready_for_review"])(
  "accepts %s on open non-drafts",
  (action) => {
    expect(parsePullRequest({ ...payload, action })?.action).toBe(action);
    expect(
      parsePullRequest({
        ...payload,
        action,
        pull_request: { ...payload.pull_request, draft: true },
      }),
    ).toBeNull();
  },
);
test("ignores irrelevant actions and rejects incomplete eligible events", () => {
  expect(parsePullRequest({ action: "edited" })).toBeNull();
  expect(() => parsePullRequest({ action: "opened" })).toThrow();
});
