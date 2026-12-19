import { NextResponse } from "next/server";
import { connection } from "next/server";
import { loginUrl } from "@/lib/auth/github";
import { appOrigin, cookieOptions, randomToken } from "@/lib/auth/session";

export async function GET() {
  await connection();
  const state = randomToken();
  const verifier = randomToken();
  const url = loginUrl(state, verifier);
  if (!url) return NextResponse.redirect(appOrigin() + "/?error=configuration");
  const response = NextResponse.redirect(url);
  response.cookies.set("github-oauth", state + "." + verifier, cookieOptions(600));
  response.headers.set("Cache-Control", "no-store");
  return response;
}
