import { Prism, useTokenize } from "prism-react-renderer";
import type { Hunk } from "@/lib/review-engine/diff";

const aliases: Record<string, string> = {
  mjs: "js",
  cjs: "js",
  mts: "ts",
  cts: "ts",
  scss: "css",
  jsonc: "json",
  mdx: "md",
  rs: "rust",
  prisma: "graphql",
};
export function languageFor(path: string) {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  const lang = Object.hasOwn(aliases, ext) ? aliases[ext] : ext;
  return Object.hasOwn(Prism.languages, lang) &&
    typeof Prism.languages[lang] === "object"
    ? lang
    : "plain";
}

function useSide(h: Hunk, old: boolean) {
  const language = languageFor(old ? (h.previousPath ?? h.path) : h.path);
  const code = h.lines
    .filter((l) => (old ? l.oldLine !== null : l.newLine !== null))
    .map((l) => l.content)
    .join("\n");
  return useTokenize({
    prism: Prism,
    code,
    language,
    grammar: code.length <= 32000 ? Prism.languages[language] : undefined,
  });
}

export function CodeHunk({ h }: { h: Hunk }) {
  const before = useSide(h, true);
  const after = useSide(h, false);
  const firstOld = h.lines.find((l) => l.oldLine !== null)?.oldLine ?? 0;
  const firstNew = h.lines.find((l) => l.newLine !== null)?.newLine ?? 0;
  return (
    <tbody>
      <tr>
        <th colSpan={4}>{h.header}</th>
      </tr>
      {h.lines.map((line, j) => {
        const tokens =
          line.newLine === null
            ? before[(line.oldLine ?? 0) - firstOld]
            : after[line.newLine - firstNew];
        return (
          <tr
            key={j}
            data-kind={line.kind}
            title={
              line.kind === "addition" ? "RIGHT · " + line.newLine : line.kind
            }
          >
            <td>{line.oldLine}</td>
            <td>{line.newLine}</td>
            <td>
              {line.kind === "addition"
                ? "+"
                : line.kind === "deletion"
                  ? "−"
                  : " "}
            </td>
            <td>
              {tokens?.map((t) => t.content).join("") === line.content
                ? tokens.map((token, i) => (
                    <span key={i} className={"syntax " + token.types.join(" ")}>
                      {token.content}
                    </span>
                  ))
                : line.content}
            </td>
          </tr>
        );
      })}
    </tbody>
  );
}
