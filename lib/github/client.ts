import "server-only";

import { createAppAuth } from "@octokit/auth-app";
import { Octokit } from "@octokit/rest";
import { appConfig } from "./config";
import { AccessError } from "../server/errors";
import { consoleLogger } from "./oauth";
import type { Session } from "./session";

const options = { log: consoleLogger, request: { timeout: 10000 } };

function appClient(installationId?: number) {
  const config = appConfig.parse(process.env);
  return new Octokit({
    ...options,
    authStrategy: createAppAuth,
    auth: {
      appId: config.GITHUB_APP_ID,
      privateKey: config.GITHUB_PRIVATE_KEY.replaceAll("\\n", "\n"),
      installationId,
    },
  });
}

export function numericId(id: string) {
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    throw new AccessError("NOT_FOUND");
  }
  return Number(id);
}

export async function userInstallations(session: Session) {
  const client = new Octokit({ ...options, auth: session.token });
  return client.paginate(client.apps.listInstallationsForAuthenticatedUser, { per_page: 100 });
}

export async function installationAccount(externalId: string) {
  const id = numericId(externalId);
  const { data } = await appClient().apps.getInstallation({ installation_id: id });
  const account = data.account;
  if (data.suspended_at || !account || !("login" in account) || data.id !== id) {
    return null;
  }
  return { accountId: String(account.id), login: account.login, type: data.target_type };
}
