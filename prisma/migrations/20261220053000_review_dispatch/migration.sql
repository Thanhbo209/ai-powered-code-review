ALTER TABLE "pull_requests" ADD COLUMN "github_updated_at" TIMESTAMPTZ(3);
ALTER TYPE "ReviewStatus" ADD VALUE 'SUPERSEDED';
CREATE TYPE "ReviewJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'SUPERSEDED');
ALTER TABLE "reviews"
  ADD COLUMN "job_status" "ReviewJobStatus",
  ADD COLUMN "job_attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "job_lease" UUID,
  ADD COLUMN "dispatch_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
CREATE INDEX "reviews_job_status_dispatch_at_idx" ON "reviews"("job_status","dispatch_at");
