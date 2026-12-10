-- Follow-up for customers who are not going ahead after their consultation
ALTER TYPE "BookingStatus" ADD VALUE 'FOLLOW_UP' BEFORE 'LOST';

ALTER TABLE "Booking"
  ADD COLUMN "followUpAt" TIMESTAMP(3),
  ADD COLUMN "followUpNote" TEXT,
  ADD COLUMN "followUpNotifiedAt" TIMESTAMP(3),
  ADD COLUMN "marketingConsent" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Booking_organizationId_followUpAt_idx" ON "Booking"("organizationId", "followUpAt");
