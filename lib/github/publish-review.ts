import "server-only";
import { appClient, currentPull, numericId, type ReviewTarget } from "./client";
import { fetchSnapshot } from "./pull-requests";
import { extract } from "../review-engine/coverage";
import {
  anchorFor,
  type Feedback,
  type Anchor,
} from "../review-engine/validate-findings";
import { feedbackBody, marker, summaryEntry, summaryBody } from "./review-body";
import { summarySchema } from "../review-engine/summary";
import { env } from "../env";
import { appSlug } from "./config";

export class StaleReview extends Error {}
export class AccessRevoked extends Error {}
export class InvalidAnchor extends Error {}
export class ReviewRejected extends Error {}
export type ReviewDraft = {
  body: string;
  comments: (Anchor & { body: string })[];
};

export function githubPublisher(
  target: ReviewTarget,
  client = appClient(numericId(target.externalId)),
  app = appClient(),
) {
  const [owner, repo] = target.fullName.split("/");
  const params = { owner, repo, pull_number: target.number };
  return {
    async find(key: string) {
      const slug = appSlug();
      if (!slug) throw new AccessRevoked();
      const reviews = await client.paginate(client.pulls.listReviews, {
        ...params,
        per_page: 100,
      });
      const existing = reviews.find(
        (r) =>
          r.user?.login === slug + "[bot]" &&
          r.commit_id === target.headSha &&
          r.body?.includes(marker(key)),
      );
      if (!existing) return null;
      if (existing.state !== "COMMENTED") throw new AccessRevoked();
      const comments = await client.paginate(
        client.pulls.listCommentsForReview,
        { ...params, review_id: existing.id, per_page: 100 },
      );
      const ids = new Map<string, string>();
      for (const comment of comments) {
        const match = /<!-- ai-review:([a-f0-9]{64}) -->/.exec(comment.body);
        if (match && comment.user?.login === slug + "[bot]")
          ids.set(match[1], String(comment.id));
      }
      return { id: String(existing.id), ids, body: existing.body ?? "" };
    },
    async prepare(
      key: string,
      findings: Feedback[],
      summaryOnly = false,
      saved?: unknown,
    ): Promise<ReviewDraft> {
      const snap = await fetchSnapshot(
        target,
        AbortSignal.timeout(45000),
        client,
      );
      if (!snap) throw new StaleReview();
      const { hunks } = extract(snap, env.REVIEW_IGNORE_PATHS);
      const comments: ReviewDraft["comments"] = [];
      const summary = [
        "Automated review · " +
          findings.length +
          " potential issue(s). Verify these suggestions before applying them.",
        marker(key),
      ];
      const change = summarySchema.safeParse(saved).data;
      if (
        change &&
        change.headSha === target.headSha &&
        change.baseSha === target.baseSha
      )
        summary.unshift(summaryBody(change));
      for (const finding of findings) {
        const anchor = summaryOnly ? null : anchorFor(finding, hunks);
        if (anchor && comments.length < 50)
          comments.push({ ...anchor, body: feedbackBody(finding) });
        else summary.push(summaryEntry(finding));
      }
      const body = summary.join("\n\n");
      if (body.length > 60000) throw Error("Review exceeds summary budget");
      return { body, comments };
    },
    async submit(draft: ReviewDraft, authorize: () => Promise<void>) {
      const { data: installation } = await app.apps.getRepoInstallation({
        owner,
        repo,
      });
      if (
        String(installation.id) !== target.externalId ||
        installation.suspended_at ||
        installation.permissions?.pull_requests !== "write"
      )
        throw new AccessRevoked();
      if (!(await currentPull(target, AbortSignal.timeout(15000), client)))
        throw new StaleReview();
      await authorize();
      const { data } = await client.pulls
        .createReview({
          ...params,
          event: "COMMENT",
          commit_id: target.headSha,
          body: draft.body,
          ...(draft.comments.length && { comments: draft.comments }),
        })
        .catch((error: unknown) => {
          const { status, response } = error as {
            status?: number;
            response?: { data?: { errors?: unknown } };
          };
          if (
            status === 422 &&
            draft.comments.length &&
            /\b(line|start_line|side|position|diff|path)\b/i.test(
              JSON.stringify(response?.data?.errors) ?? "",
            )
          )
            throw new InvalidAnchor();
          if (status === 422) throw new ReviewRejected();
          if (status === 401 || status === 403 || status === 404)
            throw new AccessRevoked();
          throw error;
        });
      return String(data.id);
    },
  };
}
