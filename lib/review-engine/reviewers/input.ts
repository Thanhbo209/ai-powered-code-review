import type { Hunk } from "../diff";

// Exclude sensitive files entirely, including continuation chunks of PEM blocks.
const sensitivePath =
  /(?:^|\/)(?:\.env(?:\.|$)|\.npmrc|\.netrc|\.pypirc|id_(?:rsa|ed25519)|secrets?\.|credentials\.)|\.(?:pem|key|p12|pfx)$/i;
export function sensitive(text: string) {
  return /(?:password|passwd|secret|api[_-]?key|access[_-]?key|token|authorization|private[_-]?key|cookie|database_url)\b["']?\s*[:=]|-----BEGIN [^-]*PRIVATE KEY|(?:bearer|basic)\s+\S+|:\/\/[^/\s]+:[^/\s]+@|(?:gh[pousr]_|github_pat_|sk-|AKIA|xox[baprs]-)[a-z0-9_-]{8,}|[a-z0-9_+/=-]{36,}/i.test(
    text,
  );
}

function priority(path: string) {
  if (
    /(^|\/)(?:readme|license|changelog|contributing)(?:\.|$)|\.(?:md|mdx|rst|txt|jsonc?|ya?ml|toml|ini|cfg|conf|properties|lock)$|(^|\/)(?:\.[^/]+(?:ignore|rc)|\.editorconfig|dockerfile|.+\.config\.[^/]+)$/i.test(
      path,
    )
  )
    return 2;
  return /(^|\/)(__tests__|tests?|e2e|fixtures)(\/|$)|\.(test|spec)\./i.test(
    path,
  )
    ? 1
    : 0;
}

export function inputs(chunks: Hunk[][]) {
  const blocked = new Set<string>();
  for (const chunk of chunks) {
    for (const h of chunk) {
      if (
        [h.path, h.previousPath ?? ""].some(
          (p) => sensitivePath.test(p) || p.split("/").some(sensitive),
        ) ||
        h.lines.some((l) =>
          /-----(BEGIN|END) [A-Z0-9 ]*PRIVATE KEY-----/i.test(l.content),
        )
      )
        blocked.add(h.path);
    }
  }
  const requests: {
    path: string;
    prompt: string;
    anchors: Map<number, string>;
  }[] = [];
  const skipped: { path: string; reason: string }[] = [];
  let redacted = 0;
  for (const chunk of [...chunks].sort(
    (a, b) => priority(a[0].path) - priority(b[0].path),
  )) {
    const path = chunk[0].path;
    if (blocked.has(path) || priority(path) === 2) {
      skipped.push({
        path,
        reason: blocked.has(path) ? "sensitive" : "documentation/configuration",
      });
      continue;
    }
    const envelope = {
      path,
      columns: ["marker", "newLine", "source"],
    };
    const overhead = Buffer.byteLength(
      JSON.stringify({ ...envelope, lines: [] }),
    );
    let lines: (string | number | null)[][] = [];
    let anchors = new Map<number, string>();
    let bytes = overhead;
    const flush = () => {
      if (anchors.size)
        requests.push({
          path,
          prompt: JSON.stringify({ ...envelope, lines }),
          anchors,
        });
      lines = [];
      anchors = new Map();
      bytes = overhead;
    };
    const initial = requests.length;
    for (const h of chunk)
      for (const l of h.lines) {
        const hidden = sensitive(l.content);
        if (hidden) redacted++;
        const encoded = [
          l.kind === "addition" ? "+" : l.kind === "deletion" ? "-" : " ",
          l.newLine,
          hidden ? "[REDACTED]" : l.content,
        ];
        const size = Buffer.byteLength(JSON.stringify(encoded));
        if (bytes + size + Number(lines.length > 0) > 5200) flush();
        if (bytes + size > 5200) {
          skipped.push({ path, reason: "oversized line" });
          continue;
        }
        bytes += size + Number(lines.length > 0);
        lines.push(encoded);
        if (!hidden && l.kind === "addition" && l.newLine !== null)
          anchors.set(l.newLine, l.content.trim());
      }
    flush();
    if (requests.length === initial)
      skipped.push({ path, reason: "no eligible added lines" });
  }
  return { requests, skipped, redacted };
}
