import "dotenv/config";
import { randomUUID, randomInt } from "node:crypto";
import { prisma } from "../lib/prisma";
import { sign } from "@octokit/webhooks-methods";
import { POST } from "../app/api/github/webhook/route";

export async function setupPR() {
  const scope = randomUUID();
  const id = randomInt(100000000000, 200000000000);
  const workspace = await prisma.workspace.create({
    data: {
      slug: scope,
      name: "test",
      installations: {
        create: {
          externalId: String(id),
          active: true,
          repositories: {
            create: {
              githubRepositoryId: BigInt(id),
              name: "sample",
              fullName: "test/sample",
              defaultBranch: "main",
              accessible: true,
              reviewEnabled: true,
            },
          },
        },
      },
    },
    include: { installations: { include: { repositories: true } } },
  });
  const installation = workspace.installations[0],
    repo = installation.repositories[0];
  const payload = {
    action: "opened",
    installation: { id },
    repository: { id },
    number: 7,
    pull_request: {
      id,
      title: "test",
      draft: false,
      state: "open",
      updated_at: "2026-12-01T00:00:00Z",
      head: { sha: "a".repeat(40) },
      base: { sha: "b".repeat(40) },
    },
  };
  async function send(delivery: string, event: unknown = payload) {
    const body = JSON.stringify(event);
    return POST(
      new Request("http://localhost/api/github/webhook", {
        method: "POST",
        body,
        headers: {
          "x-github-event": "pull_request",
          "x-github-delivery": scope + delivery,
          "x-hub-signature-256": await sign("test", body),
        },
      }),
    );
  }
  async function cleanup() {
    await prisma.$transaction([
      prisma.review.deleteMany({ where: { repositoryId: repo.id } }),
      prisma.pullRequest.deleteMany({ where: { repositoryId: repo.id } }),
      prisma.repository.delete({ where: { id: repo.id } }),
      prisma.installation.delete({ where: { id: installation.id } }),
      prisma.workspace.delete({ where: { id: workspace.id } }),
      prisma.webhookEvent.deleteMany({
        where: { deliveryId: { startsWith: scope } },
      }),
    ]);
  }
  return { send, repo, payload, scope, cleanup };
}
