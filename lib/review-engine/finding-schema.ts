import { z } from "zod";

export const findingSchema = z.strictObject({
  category: z.enum([
    "null-handling",
    "incorrect-condition",
    "race-condition",
    "resource-leak",
    "data-consistency",
    "error-handling",
  ]),
  severity: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"]),
  path: z.string().trim().min(1).max(512),
  startLine: z.int().positive(),
  endLine: z.int().positive(),
  title: z.string().trim().min(5).max(120),
  explanation: z.string().trim().min(15).max(600),
  evidence: z.string().trim().min(3).max(300),
  suggestion: z.string().trim().min(8).max(500),
  confidence: z.number().min(0).max(1),
});
export type BugFinding = z.infer<typeof findingSchema>;
export const responseSchema = z.toJSONSchema(
  z.strictObject({ findings: z.array(findingSchema).max(3) }),
);
