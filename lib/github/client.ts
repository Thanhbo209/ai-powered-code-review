import "server-only";

import { createAppAuth } from "@octokit/auth-app";
import { Octokit } from "@octokit/rest";
import { appConfig } from "./config";
import { AccessError } from "../server/errors";
import { githubLogger } from "./log";
import type { Session } from "../auth/session";

const options = { log: githubLogger, request: { timeout: 10000 } };

export function appClient(installationId?: number) {
  const config = appConfig.parse(process.env);
  return new Octokit({
    ...options,
    authStrategy: createAppAuth,
    auth: {
      appId: config.GITHUB_APP_ID,
      privateKey: config.GITHUB_PRIVATE_KEY.replaceAll("\\n", "\n"),
      // Octokit rejects an explicit undefined ID during app-level requests.
      ...(installationId !== undefined && { installationId }),
    },
  });
}

export function numericId(id: string) {
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    throw new AccessError("NOT_FOUND");
  }
  return Number(id);
}

export type ReviewTarget = {
  externalId: string;
  fullName: string;
  repositoryId: bigint;
  pullRequestId: bigint;
  number: number;
  headSha: string;
  baseSha: string;
};

export async function currentPull(
  target: ReviewTarget,
  signal: AbortSignal,
  client = appClient(numericId(target.externalId)),
  mode: "review" | "inspect" = "review",
) {
  const [owner, repo] = target.fullName.split("/");
  const { data } = await client.pulls.get({
    owner,
    repo,
    pull_number: target.number,
    request: { signal },
  });
  return (mode === "inspect" || (data.state === "open" && !data.draft)) &&
    data.head.sha === target.headSha &&
    data.base.sha === target.baseSha &&
    BigInt(data.id) === target.pullRequestId &&
    BigInt(data.base.repo.id) === target.repositoryId
    ? data
    : null;
}

export async function isCurrentPull(target: ReviewTarget, signal: AbortSignal) {
  return Boolean(await currentPull(target, signal));
}

export async function userInstallations(session: Session) {
  const client = new Octokit({ ...options, auth: session.token });
  return client.paginate(client.apps.listInstallationsForAuthenticatedUser, {
    per_page: 100,
  });
}

export async function userRepositoryIds(session: Session, externalId: string) {
  const client = new Octokit({ ...options, auth: session.token });
  const repos = await client.paginate(
    client.apps.listInstallationReposForAuthenticatedUser,
    {
      installation_id: numericId(externalId),
      per_page: 100,
    },
  );
  return repos.map((repo) => BigInt(repo.id));
}

export async function installationSnapshot(externalId: string) {
  const id = numericId(externalId);
  const { data } = await appClient().apps.getInstallation({
    installation_id: id,
  });
  const account = data.account;
  if (
    data.suspended_at ||
    !account ||
    !("login" in account) ||
    data.id !== id
  ) {
    return null;
  }
  const client = appClient(id);
  const repos = await client.paginate(
    client.apps.listReposAccessibleToInstallation,
    { per_page: 100 },
  );
  return {
    accountId: String(account.id),
    login: account.login,
    type: data.target_type,
    repositories: repos.map((repo) => ({
      githubRepositoryId: BigInt(repo.id),
      name: repo.name,
      fullName: repo.full_name,
      defaultBranch: repo.default_branch,
      isPrivate: repo.private,
    })),
  };
}

export function isGone(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error.status === 404 || error.status === 410)
  );
}
