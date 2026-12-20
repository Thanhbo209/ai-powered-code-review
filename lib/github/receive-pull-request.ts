import "server-only";
import { ZodError } from "zod";
import { prisma } from "../prisma";
import { Prisma } from "../generated/prisma/client";
import { eligibleRepository, parsePullRequest } from "./pull-request-event";

export async function receivePullRequest(deliveryId: string, payload: unknown) {
  let parsed;
  try {
    parsed = parsePullRequest(payload);
  } catch (e) {
    if (e instanceof ZodError)
      return Response.json({ error: "INVALID_PAYLOAD" }, { status: 400 });
    throw e;
  }
  if (!parsed) return Response.json({ status: "ignored" });
  const event = parsed;
  const pr = event.pull_request;
  const status = await prisma.$transaction(async (tx) => {
    // The delivery and the queued review commit together. Redis is never on this path.
    const delivery = await tx.webhookEvent.createMany({
      data: [
        {
          deliveryId,
          eventType: "pull_request",
          action: event.action,
          status: "PROCESSED",
          processedAt: new Date(),
          attempts: 1,
          payload: {
            installation: event.installation,
            repository: event.repository,
            number: event.number,
            pull_request: {
              id: pr.id,
              head: pr.head,
              base: pr.base,
              updated_at: pr.updated_at,
            },
          },
        },
      ],
      skipDuplicates: true,
    });
    if (!delivery.count) return "duplicate";
    // Serialize competing pushes for this PR, including concurrent first deliveries.
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(${BigInt(pr.id)})`;
    const repo = await tx.repository.findFirst({
      where: eligibleRepository(event),
      select: { id: true, configurationRevision: true },
    });
    if (!repo) return "ignored";
    const githubPullRequestId = BigInt(pr.id);
    const current = await tx.pullRequest.findUnique({
      where: { githubPullRequestId },
    });
    const githubUpdatedAt = new Date(pr.updated_at);
    if (
      current &&
      (current.repositoryId !== repo.id ||
        current.number !== event.number ||
        (current.githubUpdatedAt &&
          (current.githubUpdatedAt > githubUpdatedAt ||
            (+current.githubUpdatedAt === +githubUpdatedAt &&
              current.headSha !== pr.head.sha &&
              event.before !== current.headSha))))
    )
      return "ignored";
    const fields = {
      headSha: pr.head.sha,
      baseSha: pr.base.sha,
      title: pr.title,
      githubUpdatedAt,
      state: "OPEN" as const,
    };
    const pull = await tx.pullRequest.upsert({
      where: { githubPullRequestId },
      create: {
        ...fields,
        githubPullRequestId,
        number: event.number,
        repositoryId: repo.id,
      },
      update: fields,
    });
    const key = {
      repositoryId: repo.id,
      pullRequestId: pull.id,
      headSha: pr.head.sha,
      configurationRevision: repo.configurationRevision,
    };
    await tx.review.updateMany({
      where: {
        pullRequestId: pull.id,
        status: { in: ["PENDING", "PROCESSING"] },
        OR: [
          { headSha: { not: key.headSha } },
          { configurationRevision: { not: key.configurationRevision } },
        ],
      },
      data: { status: "SUPERSEDED", jobStatus: "SUPERSEDED", jobLease: null },
    });
    const created = await tx.review.createMany({
      data: [{ ...key, jobStatus: "QUEUED" }],
      skipDuplicates: true,
    });
    if (created.count) return "queued";
    // A force-push or reopening can make a previously superseded revision current again.
    const resumed = await tx.review.updateMany({
      where: {
        ...key,
        status:
          current && current.baseSha !== pr.base.sha
            ? { in: ["SUPERSEDED", "PENDING", "PROCESSING", "COMPLETED"] }
            : "SUPERSEDED",
      },
      data: {
        diffCoverage: Prisma.DbNull,
        changeSummary: Prisma.DbNull,
        requestedAt: new Date(),
        publishStatus: null,
        publishAttempts: 0,
        publishAfter: null,
        publishError: null,
        githubReviewId: null,
        summary: null,
        model: null,
        completedAt: null,
        status: "PENDING",
        jobStatus: "QUEUED",
        jobLease: null,
        jobAttempts: 0,
        dispatchAt: new Date(),
        errorMessage: null,
      },
    });
    if (resumed.count) {
      await tx.finding.deleteMany({ where: { review: key } });
    }
    return resumed.count ? "queued" : "duplicate";
  });
  return Response.json({ status }, { status: status === "queued" ? 202 : 200 });
}
