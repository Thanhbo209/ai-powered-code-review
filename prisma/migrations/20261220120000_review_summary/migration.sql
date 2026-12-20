ALTER TABLE "reviews"
  ADD COLUMN "change_summary" JSONB,
  ADD COLUMN "requested_at" TIMESTAMPTZ(3);
