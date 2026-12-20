import { z } from "zod";

const envSchema = z.object({
  GITHUB_PUBLISH_REVIEWS: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  REVIEW_IGNORE_PATHS: z
    .string()
    .default("")
    .transform((value) =>
      value
        .split(",")
        .map((path) => path.trim())
        .filter(Boolean),
    ),
  DATABASE_URL: z
    .url({
      protocol: /^postgres(ql)?$/,
      hostname: /.+/,
      error: "DATABASE_URL must be a valid PostgreSQL URL with a hostname",
    })
    .refine(
      (value) => Boolean(URL.parse(value)?.pathname.slice(1)),
      "DATABASE_URL must include a database name",
    ),

  REDIS_URL: z.url({
    protocol: /^rediss?$/,
    hostname: /.+/,
    error: "REDIS_URL must be a valid Redis URL with a hostname",
  }),
});

export const env = envSchema.parse(process.env);
