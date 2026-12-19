"use server";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/github/session";
import { installationUrl } from "@/lib/github/setup";

export async function install(workspaceId: string) {
  const session = await requireSession();
  redirect(await installationUrl(session, workspaceId));
}
