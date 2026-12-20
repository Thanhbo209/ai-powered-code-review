ALTER TABLE "findings"
  ADD COLUMN "evidence" TEXT,
  ADD COLUMN "confidence" DOUBLE PRECISION CHECK ("confidence" BETWEEN 0 AND 1);
