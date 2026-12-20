import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/auth/github";
import { appOrigin, startSession } from "@/lib/auth/session";

export async function GET(request: NextRequest) {
  const jar = await cookies();
  const [state, verifier] = (jar.get("github-oauth")?.value ?? "").split(".");
  jar.delete("github-oauth");
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const failure = () => NextResponse.redirect(appOrigin() + "/?error=login");
  if (!code || !state || !verifier || params.get("state") !== state)
    return failure();
  try {
    const { session, ttl } = await authenticate(code, verifier);
    await startSession(session, ttl);
    return NextResponse.redirect(appOrigin() + "/repositories");
  } catch {
    return failure();
  }
}
