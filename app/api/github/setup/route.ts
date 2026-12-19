import { NextRequest, NextResponse } from "next/server";
import { appOrigin, requireSession } from "@/lib/github/session";
import { connectInstallation } from "@/lib/github/installations";
import { consumeIntent } from "@/lib/github/setup";
import { numericId } from "@/lib/github/client";

export async function GET(request: NextRequest) {
  const viewer = await requireSession();
  const params = request.nextUrl.searchParams;
  const result = new URL("/repositories", appOrigin());
  try {
    const workspaceId = await consumeIntent(viewer, params.get("state"));
    result.searchParams.set("workspace", workspaceId);
    const id = params.get("installation_id") ?? "";
    numericId(id);
    await connectInstallation(viewer, workspaceId, id);
    result.searchParams.set("notice", "connected");
  } catch {
    result.searchParams.set("notice", "denied");
  }
  return NextResponse.redirect(result);
}
