import { requireSession } from "@/lib/auth/session";
import { reviewDetail } from "@/lib/dal/review-detail";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireSession();
  const review = await reviewDetail(session, (await params).id, false);
  const headers = { "Cache-Control": "private, no-store" };
  if (!review)
    return Response.json({ error: "Not found" }, { status: 404, headers });
  const { repo, number, title, details, saved, findings } = review;
  return Response.json(
    {
      repo,
      number,
      title,
      details,
      coverage: saved,
      findings,
      changeSummary: review.changeSummary,
      state: review.state,
      elapsed: review.elapsed,
    },
    { headers },
  );
}
