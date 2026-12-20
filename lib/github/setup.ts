import "server-only";
import { z } from "zod";
import { appSlug } from "./config";
import {
  digest,
  randomToken,
  sessionStore,
  type Session,
} from "../auth/session";
import { requireManager } from "./installations";
import { AccessError } from "../server/errors";

const intent = z.object({
  workspaceId: z.uuid(),
  userId: z.uuid(),
  tokenHash: z.string(),
});

export async function installationUrl(session: Session, workspaceId: string) {
  await requireManager(session, workspaceId);
  const slug = appSlug();
  if (!slug) throw new AccessError("FORBIDDEN");
  const state = randomToken();
  const record = {
    workspaceId,
    userId: session.userId,
    tokenHash: digest(session.token),
  };
  await sessionStore().set(
    "github:setup:" + digest(state),
    JSON.stringify(record),
    "EX",
    600,
  );
  return (
    "https://github.com/apps/" + slug + "/installations/new?state=" + state
  );
}

export async function consumeIntent(session: Session, state: string | null) {
  if (!state || !/^[\w-]{43}$/.test(state)) throw new AccessError("FORBIDDEN");
  const raw = await sessionStore().getdel("github:setup:" + digest(state));
  if (!raw) throw new AccessError("FORBIDDEN");
  const data = intent.parse(JSON.parse(raw));
  if (
    data.userId !== session.userId ||
    data.tokenHash !== digest(session.token)
  ) {
    throw new AccessError("FORBIDDEN");
  }
  return data.workspaceId;
}
