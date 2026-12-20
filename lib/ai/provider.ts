import "server-only";
import { generateText, jsonSchema, Output } from "ai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { z } from "zod";

export const aiConfig = z.object({
  REVIEW_AI: z.enum(["off", "local"]).default("off"),
});
export type BugModel = (
  system: string,
  prompt: string,
  schema: Record<string, unknown>,
  signal: AbortSignal,
) => Promise<unknown>;
const baseURL = "http://reviewer:8080/v1";
export const modelName = "Qwen2.5-Coder-1.5B-Instruct Q4_K_M";

export function localModel(): BugModel | undefined {
  if (aiConfig.parse(process.env).REVIEW_AI === "off") return;
  const provider = createOpenAICompatible({
    name: "local",
    baseURL,
    supportsStructuredOutputs: true,
    fetch: async (url, init) => {
      if (String(url) !== baseURL + "/chat/completions")
        throw Error("Unexpected model destination");
      return fetch(url, { ...init, redirect: "error" });
    },
  });
  return async (system, prompt, schema, signal) => {
    try {
      const { output } = await generateText({
        model: provider("qwen-local"),
        system,
        prompt,
        output: Output.object({ schema: jsonSchema(schema) }),
        temperature: 0,
        maxOutputTokens: 512,
        maxRetries: 0,
        abortSignal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
      });
      return output;
    } catch {
      // SDK errors can contain the entire request or response.
      throw new Error("Local review unavailable or invalid");
    }
  };
}
