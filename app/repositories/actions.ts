"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSession, clearSession } from "@/lib/github/session";
import { connectInstallation } from "@/lib/github/installations";
import { manageLink, toggleReview } from "@/lib/github/repositories";

export async function signOut() {
  await clearSession();
  redirect("/");
}

export async function updateRepository(
  workspaceId: string,
  action: "connect" | "sync" | "disconnect" | "enable" | "disable",
  id: string,
) {
  const session = await requireSession();
  const path = "/repositories?workspace=" + encodeURIComponent(workspaceId);
  try {
    if (action === "enable" || action === "disable") {
      await toggleReview(session, workspaceId, z.uuid().parse(id), action === "enable");
    } else if (action === "connect") {
      await connectInstallation(session, workspaceId, id);
    } else if (action === "sync" || action === "disconnect") {
      await manageLink(session, workspaceId, id, action);
    } else {
      throw new Error("Invalid action");
    }
  } catch {
    redirect(path + "&notice=denied");
  }
  redirect(path + "&notice=" + action);
}
