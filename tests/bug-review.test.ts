import { expect, test, vi } from "vitest";
import { aiConfig, localModel } from "../lib/ai/provider";
import { reviewBugs } from "../lib/review-engine/reviewers/bug";
import { examples, fixture } from "../lib/review-engine/reviewers/fixtures";
import { inputs } from "../lib/review-engine/reviewers/input";
vi.mock("server-only", () => ({}));
const signal = new AbortController().signal;
const defect = {
  path: "sample.js",
  category: "null-handling",
  severity: "HIGH",
  title: "Null user dereference",
  explanation: "A null user causes a TypeError when reading the name.",
  startLine: 2,
  endLine: 2,
  evidence: examples[0].content,
  suggestion: "Check for null before reading name.",
  confidence: 0.9,
};

test.each(examples)(
  "rejects unsupported null claims for $label",
  async ({ content, expected }) => {
    const report = await reviewBugs(
      fixture(content),
      async () => ({ findings: [{ ...defect, evidence: content }, defect] }),
      signal,
    );
    expect(report.findings).toHaveLength(expected);
    if (expected) expect(report.findings[0]).toEqual(defect);
  },
);

test("discards invalid responses, fabricated evidence, other paths and unanchored claims", async () => {
  for (const result of [
    null,
    "invalid",
    {},
    {
      findings: [
        {},
        { ...defect, path: "other.ts" },
        { ...defect, evidence: "fake();" },
      ],
    },
    {
      findings: [
        { ...defect, startLine: 1, endLine: 1 },
        { ...defect, startLine: 9, endLine: 9 },
        { ...defect, confidence: 1.5 },
      ],
    },
  ]) {
    expect(
      (await reviewBugs(fixture(defect.evidence), async () => result, signal))
        .findings,
    ).toEqual([]);
  }
});
test("redacts secrets, excludes sensitive paths and caps model calls", () => {
  const chunks = fixture(defect.evidence);
  chunks[0][0].lines[0].content = 'const password = "private";';
  const { requests } = inputs(Array(7).fill(chunks[0]));
  expect(requests).toHaveLength(3);
  expect(requests[0].prompt).not.toContain("private");
  expect(requests[0].prompt).toContain("[REDACTED]");
  chunks[0][0].path = ".env.local";
  expect(inputs(chunks).requests).toHaveLength(0);
});
test("AI defaults off and the SDK cannot follow a remote redirect", async () => {
  expect(aiConfig.parse({}).REVIEW_AI).toBe("off");
  expect(aiConfig.safeParse({ REVIEW_AI: "cloud" }).success).toBe(false);
  vi.stubEnv("REVIEW_AI", "local");
  const fetch = vi.fn().mockRejectedValue(new Error("private"));
  vi.stubGlobal("fetch", fetch);
  try {
    await expect(localModel()!("test", "test", {}, signal)).rejects.toThrow(
      "Local review unavailable or invalid",
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0][0])).toBe(
      "http://reviewer:8080/v1/chat/completions",
    );
    expect(fetch.mock.calls[0][1].redirect).toBe("error");
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
