import type { Hunk } from "../diff";
export const examples = [
  { label: "null dereference", content: "return user.name;", expected: 1 },
  { label: "optional chaining", content: "return user?.name;", expected: 0 },
];
export function fixture(content: string): Hunk[][] {
  return [
    [
      {
        path: "sample.js",
        header: "@@ -1 +1,2 @@",
        lines: [
          {
            kind: "context",
            oldLine: 1,
            newLine: 1,
            content: "const user = null;",
          },
          { kind: "addition", oldLine: null, newLine: 2, content },
        ],
      },
    ],
  ];
}
