import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, link, unlink } from "node:fs/promises";
import { pipeline } from "node:stream/promises";

const url =
  "https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/resolve/f86cb2c1fa58255f8052cc32aeede1b7482d4361/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf";
const checksum =
  "cc324af070c2ecbfd324a30884d2f951a7ff756aba85cb811a6ec436933bb046";
await mkdir(".models", { recursive: true });
const tmp = ".models/qwen-" + process.pid + ".partial";
const hash = createHash("sha256");
const response = await fetch(url);
if (!response.ok || !response.body) throw new Error("Cannot download model");
try {
  await pipeline(
    response.body,
    async function* (source) {
      for await (const chunk of source) {
        hash.update(chunk);
        yield chunk;
      }
    },
    createWriteStream(tmp, { flags: "wx" }),
  );
  if (hash.digest("hex") !== checksum)
    throw new Error("Unexpected model checksum");
  await link(tmp, ".models/qwen.gguf");
  console.log("Verified local model.");
} finally {
  await unlink(tmp).catch(() => {});
}
