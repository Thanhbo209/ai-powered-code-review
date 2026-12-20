CREATE TYPE "PublishStatus" AS ENUM ('PENDING','SENDING','PUBLISHED','STALE','FAILED','UNCERTAIN');
ALTER TABLE "reviews"
  ADD COLUMN "publish_status" "PublishStatus",
  ADD COLUMN "publish_after" TIMESTAMPTZ(3),
  ADD COLUMN "publish_attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "publish_error" TEXT,
  ADD COLUMN "github_review_id" TEXT;
CREATE INDEX "reviews_publish_status_publish_after_idx" ON "reviews" ("publish_status","publish_after");
ALTER TABLE "findings" ADD COLUMN "fingerprint" TEXT, ADD COLUMN "github_comment_id" TEXT;
