import type { Hunk } from "../diff";

// Exclude sensitive files entirely, including continuation chunks of PEM blocks.
const sensitivePath =
  /(?:^|\/)(?:\.env(?:\.|$)|\.npmrc|\.netrc|\.pypirc|id_(?:rsa|ed25519)|secrets?\.|credentials\.)|\.(?:pem|key|p12|pfx)$/i;
export function sensitive(text: string) {
  return /(?:password|passwd|secret|api[_-]?key|access[_-]?key|token|authorization|private[_-]?key|cookie|database_url)\b["']?\s*[:=]|-----BEGIN [^-]*PRIVATE KEY|(?:bearer|basic)\s+\S+|:\/\/[^/\s]+:[^/\s]+@|(?:gh[pousr]_|github_pat_|sk-|AKIA|xox[baprs]-)[a-z0-9_-]{8,}|[a-z0-9_+/=-]{36,}/i.test(
    text,
  );
}

export function inputs(chunks: Hunk[][]) {
  const blocked = new Set<string>();
  for (const chunk of chunks) {
    for (const h of chunk) {
      if (
        [h.path, h.previousPath ?? ""].some(
          (p) => sensitivePath.test(p) || sensitive(p),
        ) ||
        h.lines.some((l) => l.content.includes("PRIVATE KEY-----"))
      )
        blocked.add(h.path);
    }
  }
  const requests: {
    path: string;
    prompt: string;
    anchors: Map<number, string>;
  }[] = [];
  let excluded = 0;
  for (const chunk of chunks) {
    const path = chunk[0].path;
    if (blocked.has(path) || requests.length >= 3) {
      excluded++;
      continue;
    }
    const anchors = new Map<number, string>();
    const lines = chunk.flatMap((h) =>
      h.lines.map((l) => {
        const hidden = sensitive(l.content);
        const code = hidden ? "[REDACTED]" : l.content;
        if (!hidden && l.kind === "addition" && l.newLine !== null)
          anchors.set(l.newLine, code.trim());
        return [
          l.kind === "addition" ? "+" : l.kind === "deletion" ? "-" : " ",
          l.newLine,
          code,
        ];
      }),
    );
    const prompt = JSON.stringify({
      path,
      columns: ["marker", "newLine", "source"],
      lines,
    });
    if (!anchors.size || Buffer.byteLength(prompt) > 5200) {
      excluded++;
      continue;
    }
    requests.push({ path, prompt, anchors });
  }
  return { requests, excluded };
}
