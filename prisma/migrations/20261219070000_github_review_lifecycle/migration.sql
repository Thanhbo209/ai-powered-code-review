BEGIN;
SET LOCAL TIME ZONE 'UTC';

-- The old schema lacks GitHub branch, base SHA and finding metadata.
-- Reject populated installations before replacing any legacy fields.
LOCK TABLE repositories, pull_requests, reviews, findings, webhook_events IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT FROM repositories) OR EXISTS (SELECT FROM webhook_events WHERE installation_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Backfill GitHub metadata and archive webhook installation links before migrating populated tables';
  END IF;
END $$;

-- CreateEnum
CREATE TYPE "PullRequestState" AS ENUM ('OPEN', 'CLOSED', 'MERGED');

-- CreateEnum
CREATE TYPE "FindingSeverity" AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO');

-- CreateEnum
CREATE TYPE "WebhookStatus" AS ENUM ('PENDING', 'PROCESSING', 'PROCESSED', 'FAILED');

ALTER TYPE "ReviewStatus" RENAME VALUE 'RUNNING' TO 'PROCESSING';

-- DropForeignKey
ALTER TABLE "reviews" DROP CONSTRAINT "reviews_repository_id_pull_request_number_fkey";

-- DropForeignKey
ALTER TABLE "webhook_events" DROP CONSTRAINT "webhook_events_installation_id_fkey";

-- DropIndex
DROP INDEX "findings_external_id_key";

-- DropIndex
DROP INDEX "pull_requests_external_id_key";

-- DropIndex
DROP INDEX "repositories_external_id_key";

-- DropIndex
DROP INDEX "reviews_external_id_key";

-- DropIndex
DROP INDEX "reviews_identity_key";

-- DropIndex
ALTER INDEX "webhook_events_external_id_key" RENAME TO "webhook_events_delivery_id_key";

-- DropIndex
DROP INDEX "webhook_events_installation_id_idx";

-- AlterTable
ALTER TABLE "findings" DROP COLUMN "external_id",
DROP COLUMN "line",
DROP COLUMN "message",
ADD COLUMN     "category" TEXT NOT NULL,
ADD COLUMN     "description" TEXT NOT NULL,
ADD COLUMN     "end_line" INTEGER,
ADD COLUMN     "severity" "FindingSeverity" NOT NULL,
ADD COLUMN     "start_line" INTEGER,
ADD COLUMN     "suggestion" TEXT,
ADD COLUMN     "title" TEXT NOT NULL,
ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "pull_requests" DROP COLUMN "external_id",
ADD COLUMN     "base_sha" TEXT NOT NULL,
ADD COLUMN     "github_pull_request_id" BIGINT NOT NULL,
ADD COLUMN     "state" "PullRequestState" NOT NULL DEFAULT 'OPEN',
ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL,
ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "repositories" DROP COLUMN "external_id",
ADD COLUMN     "configuration_revision" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "default_branch" TEXT NOT NULL,
ADD COLUMN     "github_repository_id" BIGINT NOT NULL,
ADD COLUMN     "is_private" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "name" TEXT NOT NULL,
ADD COLUMN     "review_enabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL,
ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "reviews" DROP COLUMN "external_id",
DROP COLUMN "pull_request_number",
ADD COLUMN     "completed_at" TIMESTAMP(3),
ADD COLUMN     "error_message" TEXT,
ADD COLUMN     "model" TEXT,
ADD COLUMN     "pull_request_id" UUID NOT NULL,
ADD COLUMN     "summary" TEXT,
ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL,
ALTER COLUMN "id" DROP DEFAULT,
DROP COLUMN "configuration_revision",
ADD COLUMN     "configuration_revision" INTEGER NOT NULL,
ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "avatar_url" TEXT;

-- AlterTable
ALTER TABLE "webhook_events" RENAME COLUMN "external_id" TO "delivery_id";
ALTER TABLE "webhook_events"
DROP COLUMN "installation_id",
ADD COLUMN     "action" TEXT,
ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "error_message" TEXT,
ADD COLUMN     "status" "WebhookStatus" NOT NULL DEFAULT 'PENDING',
ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "received_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "processed_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "workspaces" ADD COLUMN "slug" TEXT;
UPDATE "workspaces" SET "slug" = id::text;
ALTER TABLE "workspaces" ALTER COLUMN "slug" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "pull_requests_github_pull_request_id_key" ON "pull_requests"("github_pull_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "pull_requests_repository_id_id_key" ON "pull_requests"("repository_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "repositories_github_repository_id_key" ON "repositories"("github_repository_id");

-- CreateIndex
CREATE INDEX "reviews_repository_id_pull_request_id_idx" ON "reviews"("repository_id", "pull_request_id");

-- CreateIndex
CREATE INDEX "reviews_status_created_at_idx" ON "reviews"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_repository_id_pull_request_id_head_sha_configuratio_key" ON "reviews"("repository_id", "pull_request_id", "head_sha", "configuration_revision");

UPDATE "webhook_events" SET "status" = 'PROCESSED' WHERE "processed_at" IS NOT NULL;

-- CreateIndex
CREATE INDEX "webhook_events_status_received_at_idx" ON "webhook_events"("status", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "workspaces_slug_key" ON "workspaces"("slug");

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_repository_id_fkey" FOREIGN KEY ("repository_id") REFERENCES "repositories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_repository_id_pull_request_id_fkey" FOREIGN KEY ("repository_id", "pull_request_id") REFERENCES "pull_requests"("repository_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
COMMIT;
