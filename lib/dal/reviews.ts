import "server-only";

import { prisma } from "../prisma";

// A queued job is only eligible while both the installation and repo are active.
// Workers must check the result before contacting an AI provider.
export async function claimPendingReview(reviewId: string) {
  const result = await prisma.review.updateMany({
    where: {
      id: reviewId,
      status: "PENDING",
      OR: [{ jobStatus: null }, { jobStatus: "COMPLETED" }],
      repository: { accessible: true, reviewEnabled: true, installation: { active: true } },
    },
    data: { status: "PROCESSING" },
  });
  return result.count === 1;
}
