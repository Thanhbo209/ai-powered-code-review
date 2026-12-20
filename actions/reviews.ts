"use server";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { requestReview } from "@/lib/dal/review-history";

export async function rerunReview(id: string) {
  const session = await requireSession();
  const queued = await requestReview(session, id).catch(() => false);
  redirect(
    "/reviews/" +
      encodeURIComponent(id) +
      (queued ? "?notice=queued" : "?notice=unavailable"),
  );
}
