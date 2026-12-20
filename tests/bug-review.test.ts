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
test("redacts secrets and excludes sensitive paths without limiting requests", () => {
  const chunks = fixture(defect.evidence);
  chunks[0][0].lines[0].content = 'const password = "private";';
  const { requests } = inputs(Array(7).fill(chunks[0]));
  expect(requests).toHaveLength(7);
  expect(requests[0].prompt).not.toContain("private");
  expect(requests[0].prompt).toContain("[REDACTED]");
  chunks[0][0].path = ".env.local";
  expect(inputs(chunks).requests).toHaveLength(0);
});
test("checks every source chunk sequentially before tests and skips configuration", async () => {
  const paths = [
    "README.md",
    "tests/a.test.ts",
    "package.json",
    "config.yml",
    ".gitignore",
    ".dockerignore",
    "api.ts",
    "src/long/nested/directory/with/another/module.ts",
    "worker.ts",
    "migration.sql",
    "view.tsx",
  ];
  const chunks = paths.map((path) => [
    { ...fixture(defect.evidence)[0][0], path },
  ]);
  const calls: string[] = [];
  let active = 0;
  const renew = vi.fn(async () => {});
  const report = await reviewBugs(
    chunks,
    async (_, prompt) => {
      active++;
      await Promise.resolve();
      if (active !== 1) throw Error("concurrent");
      calls.push(JSON.parse(prompt).path);
      active--;
      return { findings: [] };
    },
    signal,
    renew,
  );
  expect(calls).toEqual([...paths.slice(6), "tests/a.test.ts"]);
  expect(renew).toHaveBeenCalledTimes(6);
  expect(report.ai.files.map((f) => f.path)).toEqual(calls);
  expect(report.ai.skipped).toHaveLength(5);
});

test("splits long inputs by byte length and retains exact anchors", () => {
  const chunks = fixture(defect.evidence);
  const h = chunks[0][0];
  h.lines = Array.from({ length: 4 }, (_, i) => ({
    ...h.lines[1],
    newLine: i + 1,
    content: "界".repeat(600),
  }));
  const { requests } = inputs(chunks);
  expect(requests.length).toBeGreaterThan(1);
  expect(requests.flatMap((r) => [...r.anchors.keys()])).toEqual([1, 2, 3, 4]);
  for (const r of requests)
    expect(Buffer.byteLength(r.prompt)).toBeLessThanOrEqual(5200);
});

test("excludes PEM across chunks but allows a literal marker fragment in code", () => {
  const code = fixture('text.includes("PRIVATE KEY-----")');
  expect(inputs(code).requests).toHaveLength(1);
  expect(
    inputs([...code, ...fixture("-----BEGIN RSA PRIVATE KEY-----")]).requests,
  ).toHaveLength(0);
});

test("retries a failed chunk and continues with later chunks without replaying successes", async () => {
  const model = vi
    .fn()
    .mockResolvedValue({ findings: [] })
    .mockResolvedValueOnce({ findings: [] })
    .mockRejectedValueOnce(Error())
    .mockRejectedValueOnce(Error());
  const result = await reviewBugs(
    Array(4).fill(fixture(defect.evidence)[0]),
    model,
    signal,
  );
  expect(model).toHaveBeenCalledTimes(5);
  expect(result.ai.files).toEqual([{ path: "sample.js", count: 3 }]);
  expect(result.ai.skipped).toEqual([
    { path: "sample.js", reason: "model failed twice" },
  ]);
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
