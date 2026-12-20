import { expect, test, vi } from "vitest";
import { parsePatch, rightAnchor } from "../lib/review-engine/diff";
import { analyze } from "../lib/review-engine/chunks";
import { fetchSnapshot, type ChangedFile } from "../lib/github/pull-requests";
vi.mock("server-only", () => ({}));

const added = {
  filename: "src/new.ts",
  status: "added",
  additions: 2,
  deletions: 0,
  patch: "@@ -0,0 +1,2 @@\n+one\n+two\n\\ No newline at end of file",
};
const deleted = {
  ...added,
  status: "removed",
  additions: 0,
  deletions: 1,
  patch: "@@ -1 +0,0 @@\n-old",
};
const rename = {
  ...added,
  previous_filename: "src/old.ts",
  status: "renamed",
  deletions: 1,
  patch:
    "@@ -3,2 +3,2 @@ fn\r\n same\r\n-old\r\n+new\r\n@@ -12 +12,2 @@\r\n last\r\n++value\r\n",
};
const snapshot = (...files: ChangedFile[]) => ({
  baseSha: "base",
  headSha: "head",
  files,
  totalFiles: files.length,
});

test("maps CRLF multi-hunk edits to the renamed path and only right-side additions", () => {
  const parsed = parsePatch(rename);
  if (!("hunks" in parsed)) throw Error(parsed.reason);
  const [a, b] = parsed.hunks;
  expect(a.previousPath).toBe("src/old.ts");
  expect(a.lines.map((l) => [l.oldLine, l.newLine, l.kind])).toEqual([
    [3, 3, "context"],
    [4, null, "deletion"],
    [null, 4, "addition"],
  ]);
  expect(b.lines[1].content).toBe("+value");
  expect(
    parsed.hunks
      .flatMap((h) => h.lines.map((l) => rightAnchor(h, l)))
      .filter(Boolean),
  ).toEqual(
    [4, 13].map((line) => ({ line, side: "RIGHT", path: rename.filename })),
  );
  expect(parsePatch(deleted)).toMatchObject({
    hunks: [{ lines: [{ oldLine: 1, newLine: null }] }],
  });
  expect(parsePatch(added)).toMatchObject({
    hunks: [{ lines: [{ newLine: 1 }, { newLine: 2 }] }],
  });
});

test("reports all exclusions and incomplete patches without emitting anchors", () => {
  const cases: [Partial<ChangedFile>, string][] = [
    [{ filename: "x/yarn.lock" }, "lockfile"],
    [{ filename: "generated/api.ts" }, "generated"],
    [{ filename: "ignored/a.ts" }, "ignored"],
    [{ patch: "Binary files a and b differ" }, "binary"],
    [{ patch: undefined }, "missing"],
    [{ patch: "@@ -0,0 +1,2 @@\n+one" }, "truncated"],
    [{ additions: 3 }, "truncated"],
    [{ patch: "x".repeat(200001) }, "too-large"],
    [deleted, "no-right-side-changes"],
    [{ status: "renamed", patch: undefined, additions: 0 }, "rename-only"],
  ];
  const result = analyze(
    {
      ...snapshot(
        ...cases.map(([f], i) => ({ ...added, filename: String(i), ...f })),
      ),
      totalFiles: cases.length + 1,
    },
    ["ignored/**"],
  );
  expect(result.coverage).toMatchObject({
    partial: true,
    unlisted: 1,
    includedFiles: 0,
  });
  expect(result.coverage.skipped.map((f) => f.reason)).toEqual(
    cases.map((c) => c[1]),
  );
  expect(result.chunks).toEqual([]);
});

test("groups nearby hunks and splits long files without dropping or shifting anchors", () => {
  expect(analyze(snapshot(rename)).chunks[0]).toHaveLength(2);
  const patch = ["@@ -0,0 +1,100 @@", ...Array(100).fill('+🔧"test')].join(
    "\n",
  );
  const result = analyze(
    snapshot({ ...added, patch, additions: 100 }),
    [],
    400,
  );
  expect(result.coverage.partial).toBe(false);
  expect(result.chunks.length).toBeGreaterThan(1);
  for (const chunk of result.chunks)
    expect(Buffer.byteLength(JSON.stringify(chunk))).toBeLessThanOrEqual(400);
  expect(
    result.chunks
      .flat(2)
      .flatMap((h) => h.lines.map((l) => rightAnchor(h, l)?.line)),
  ).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
  expect(analyze(snapshot(added), [], 30).coverage).toMatchObject({
    partial: true,
    chunkCount: 0,
    skipped: [{ reason: "line-too-large" }],
  });
});

const target = {
  externalId: "1",
  repositoryId: BigInt(2),
  pullRequestId: BigInt(3),
  fullName: "owner/project",
  number: 1,
  baseSha: "base",
  headSha: "head",
};
const metadata = {
  id: 3,
  state: "open",
  draft: false,
  base: { repo: { id: 2 }, sha: "base" },
  head: { sha: "head" },
  changed_files: 101,
};
test("paginates files, rejects either moving revision and skips stale reads", async () => {
  const get = vi.fn().mockResolvedValue({ data: metadata });
  const listFiles = vi.fn(async ({ page }: { page: number }) => ({
    data:
      page === 1
        ? Array.from({ length: 100 }, (_, i) => ({
            ...added,
            filename: String(i),
          }))
        : [rename],
  }));
  const read = () =>
    fetchSnapshot(target, new AbortController().signal, {
      pulls: { get, listFiles },
    } as unknown as Parameters<typeof fetchSnapshot>[2]);
  expect((await read())?.files).toHaveLength(101);
  expect(listFiles.mock.calls.map(([p]) => p.page)).toEqual([1, 2]);
  for (const field of ["base", "head"] as const) {
    get
      .mockResolvedValueOnce({ data: metadata })
      .mockResolvedValueOnce({
        data: { ...metadata, [field]: { ...metadata[field], sha: "other" } },
      });
    expect(await read()).toBeNull();
  }
  listFiles.mockClear();
  get.mockResolvedValueOnce({ data: { ...metadata, draft: true } });
  expect(await read()).toBeNull();
  expect(listFiles).not.toHaveBeenCalled();
});
