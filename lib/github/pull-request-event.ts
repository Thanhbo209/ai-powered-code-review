import { z } from "zod";

const actions = new Set([
  "opened",
  "synchronize",
  "reopened",
  "ready_for_review",
]);
const id = z.number().int().positive();
const sha = z.string().regex(/^[a-f0-9]{40}$/);
const envelope = z.object({ action: z.string().min(1) });
const event = envelope.extend({
  installation: z.object({ id }),
  repository: z.object({ id }),
  number: id,
  before: sha.optional(),
  pull_request: z.object({
    id,
    title: z.string(),
    draft: z.boolean(),
    state: z.enum(["open", "closed"]),
    updated_at: z.iso.datetime(),
    base: z.object({ sha }),
    head: z.object({ sha }),
  }),
});

export type PullRequestEvent = z.infer<typeof event>;

export function parsePullRequest(payload: unknown) {
  const { action } = envelope.parse(payload);
  if (!actions.has(action)) return null;
  const parsed = event.parse(payload);
  return parsed.pull_request.draft || parsed.pull_request.state !== "open"
    ? null
    : parsed;
}

export function eligibleRepository(event: PullRequestEvent) {
  return {
    githubRepositoryId: BigInt(event.repository.id),
    accessible: true,
    reviewEnabled: true,
    installation: { externalId: String(event.installation.id), active: true },
  };
}
