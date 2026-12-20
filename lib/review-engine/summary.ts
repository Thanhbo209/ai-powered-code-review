import { z } from "zod";
import type { Snapshot } from "../github/pull-requests";
import { changes, type Coverage } from "./changes";
import { sensitive } from "./reviewers/input";
import { parsePatch } from "./diff";

const count = z.int().nonnegative();
const text = z.string().trim().min(1).max(600);
const component = z.strictObject({
  name: text,
  files: count,
  additions: count,
  deletions: count,
});
export const summarySchema = z.strictObject({
  headSha: text,
  baseSha: text,
  totalFiles: count,
  additions: count.nullable(),
  deletions: count.nullable(),
  counts: z.strictObject({
    added: count,
    removed: count,
    renamed: count,
    modified: count,
  }),
  components: z.array(component),
  exclusions: z.array(
    z.strictObject({ path: z.string().min(1), reason: text }),
  ),
  unlisted: count,
  intent: text,
  behavior: z.array(text).min(1),
  risks: z.array(text),
  tests: z.array(text).min(1),
  limitations: z.array(text),
});
export type ChangeSummary = z.infer<typeof summarySchema>;

const checks = new Map([
  [
    "Access & data",
    [
      "Access or data visibility may change.",
      "Verify access with an authorized user and an unrelated workspace.",
    ],
  ],
  [
    "Database",
    [
      "Existing records may be affected by schema changes.",
      "Apply migrations to a database with existing rows and verify reads and writes.",
    ],
  ],
  [
    "Worker",
    [
      "Concurrent or retried jobs may repeat work.",
      "Replay a job after a timeout and check for duplicate side effects.",
    ],
  ],
  [
    "API & GitHub",
    [
      "Clients or webhook deliveries may encounter new failure paths.",
      "Exercise a valid request, a rejected request and a duplicate delivery.",
    ],
  ],
  [
    "Review engine",
    [
      "Finding quality or line mapping may change.",
      "Compare a known defect with a clean fixture and verify the reported line.",
    ],
  ],
  [
    "Interface",
    [
      "Navigation or displayed state may change.",
      "Check empty, loading and populated views on mobile and desktop.",
    ],
  ],
]);

export function summarize(
  snapshot: Snapshot,
  coverage: Coverage,
): ChangeSummary {
  const observed = changes(snapshot, coverage);
  const title = snapshot.totals?.title?.trim();
  const intent =
    title && !sensitive(title)
      ? title.slice(0, 300)
      : "Intent unavailable from PR metadata.";
  const risks: string[] = [],
    tests: string[] = [],
    behavior: string[] = [],
    limitations: string[] = [];
  for (const { name } of observed.components) {
    const check = checks.get(name);
    if (check) {
      risks.push(check[0]);
      tests.push(check[1]);
    }
  }
  const excluded = new Set(observed.exclusions.map((e) => e.path));
  for (const file of snapshot.files) {
    if (excluded.has(file.filename) || behavior.length >= 5) continue;
    const patch = parsePatch(file);
    if (!("hunks" in patch)) continue;
    for (const line of patch.hunks.flatMap((h) => h.lines)) {
      if (line.kind === "context" || sensitive(line.content)) continue;
      const symbol =
        /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|class|def|fn|interface|enum)\s+([A-Za-z_$][\w$]{0,80})\b/.exec(
          line.content,
        )?.[1];
      if (symbol && behavior.length < 5)
        behavior.push(
          (line.kind === "addition" ? "Added" : "Removed") +
            " declaration for " +
            symbol +
            ".",
        );
    }
  }
  if (!behavior.length)
    behavior.push(
      "No behavior change could be established from the available declarations.",
    );
  if (!tests.length)
    tests.push(
      "Compare the changed paths against the base revision with the relevant regression suite.",
    );
  if (observed.unlisted)
    limitations.push(
      observed.unlisted + " changed files were absent from the file list.",
    );
  if (excluded.size)
    limitations.push(excluded.size + " files had excluded changes.");
  if (!coverage.ai) limitations.push("AI analysis was not recorded.");
  if (coverage.ai?.redacted)
    limitations.push(
      coverage.ai.redacted + " lines were redacted before analysis.",
    );
  if (coverage.ai?.rejected)
    limitations.push(
      coverage.ai.rejected + " unsupported model outputs were discarded.",
    );
  return summarySchema.parse({
    ...observed,
    intent,
    behavior,
    risks,
    tests,
    limitations,
  });
}
