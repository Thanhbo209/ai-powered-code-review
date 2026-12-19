-- Existing links require fresh GitHub verification before use.
ALTER TABLE "installations"
  ADD COLUMN "account_login" TEXT,
  ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "sync_version" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "synced_at" TIMESTAMPTZ(3);

ALTER TABLE "repositories"
  ADD COLUMN "accessible" BOOLEAN NOT NULL DEFAULT false,
  ALTER COLUMN "review_enabled" SET DEFAULT false;
