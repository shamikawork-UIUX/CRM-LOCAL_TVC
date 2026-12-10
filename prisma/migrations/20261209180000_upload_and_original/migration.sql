ALTER TYPE "DocHandledBy" ADD VALUE IF NOT EXISTS 'UPLOAD_AND_ORIGINAL';

ALTER TABLE "ApplicationDocument" ADD COLUMN "handledBy" "DocHandledBy" NOT NULL DEFAULT 'AGENCY_COLLECTS';

-- Existing rows: documents the customer handles themselves keep that meaning.
UPDATE "ApplicationDocument" SET "handledBy" = 'CUSTOMER_SUBMITS_DIRECTLY' WHERE "status" = 'CUSTOMER_HANDLES';
