import type { Snapshot } from "../github/pull-requests";
import type { analyze } from "./chunks";
import type { reviewBugs } from "./reviewers/bug";

export type Coverage = ReturnType<typeof analyze>["coverage"] & {
  ai?: Awaited<ReturnType<typeof reviewBugs>>["ai"];
};

export function subsystem(path: string) {
  if (/(^|\/)(tests?|e2e|__tests__|fixtures)(\/|$)|\.(test|spec)\./i.test(path))
    return "Tests";
  if (/^(prisma|db|migrations)\/|\.sql$/i.test(path)) return "Database";
  if (/^(lib\/auth|lib\/dal|auth)\//.test(path)) return "Access & data";
  if (/^(app\/api|api|lib\/github)\//.test(path)) return "API & GitHub";
  if (/^(worker|lib\/queue)\//.test(path)) return "Worker";
  if (/^lib\/(ai|review-engine)\//.test(path)) return "Review engine";
  if (/^(app|components|styles|public)\//.test(path)) return "Interface";
  if (/\.mdx?$|^docs\//i.test(path)) return "Documentation";
  return path.includes("/") ? path.split("/")[0].slice(0, 100) : "Root";
}

export function changes(snapshot: Snapshot, coverage: Coverage) {
  const groups = new Map<
    string,
    { name: string; files: number; additions: number; deletions: number }
  >();
  const counts = { added: 0, removed: 0, renamed: 0, modified: 0 };
  for (const f of snapshot.files) {
    const name = subsystem(f.filename);
    const group = groups.get(name) ?? {
      name,
      files: 0,
      additions: 0,
      deletions: 0,
    };
    group.files++;
    group.additions += f.additions;
    group.deletions += f.deletions;
    groups.set(name, group);
    counts[
      f.status === "added" || f.status === "removed" || f.status === "renamed"
        ? f.status
        : "modified"
    ]++;
  }
  const components = [...groups.values()].sort(
    (a, b) => b.files - a.files || a.name.localeCompare(b.name),
  );
  // Older snapshots may have only file-level metadata. Never invent missing totals.
  const sum = (key: "additions" | "deletions") =>
    snapshot.totals?.[key] ??
    (snapshot.files.length === snapshot.totalFiles
      ? components.reduce((n, c) => n + c[key], 0)
      : null);
  return {
    headSha: snapshot.headSha,
    baseSha: snapshot.baseSha,
    totalFiles: snapshot.totalFiles,
    additions: sum("additions"),
    deletions: sum("deletions"),
    counts,
    components,
    unlisted: coverage.unlisted,
    exclusions: [...coverage.skipped, ...(coverage.ai?.skipped ?? [])],
  };
}
