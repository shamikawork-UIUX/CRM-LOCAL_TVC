-- CreateEnum
CREATE TYPE "ConsultationType" AS ENUM ('VIDEO', 'OFFICE', 'HOME');

-- CreateEnum
CREATE TYPE "ConsultationStatus" AS ENUM ('SCHEDULED', 'ATTENDED', 'NO_SHOW', 'CANCELLED');

-- CreateEnum
CREATE TYPE "UnavailableType" AS ENUM ('LEAVE', 'PERSONAL', 'OTHER');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Stage" ADD VALUE 'PROCESSING';
ALTER TYPE "Stage" ADD VALUE 'HANDED_OVER';

-- AlterTable
ALTER TABLE "Application" ADD COLUMN     "bookingId" TEXT,
ADD COLUMN     "customerMessage" TEXT,
ADD COLUMN     "handedOverAt" TIMESTAMP(3),
ADD COLUMN     "internalNote" TEXT,
ADD COLUMN     "onHold" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "purpose" TEXT,
ADD COLUMN     "ref" INTEGER;

-- AlterTable
ALTER TABLE "ApplicationDocument" ADD COLUMN     "reviewedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "assignedAt" TIMESTAMP(3),
ADD COLUMN     "consultationStatus" "ConsultationStatus" NOT NULL DEFAULT 'SCHEDULED',
ADD COLUMN     "consultationType" "ConsultationType" NOT NULL DEFAULT 'OFFICE',
ADD COLUMN     "durationMin" INTEGER NOT NULL DEFAULT 60,
ADD COLUMN     "meetingLink" TEXT,
ADD COLUMN     "meetingSentAt" TIMESTAMP(3),
ADD COLUMN     "paidAt" TIMESTAMP(3),
ADD COLUMN     "paymentAmount" INTEGER,
ADD COLUMN     "paymentCurrency" TEXT NOT NULL DEFAULT 'LKR',
ADD COLUMN     "paymentMethod" TEXT,
ADD COLUMN     "paymentRef" TEXT,
ADD COLUMN     "purpose" TEXT,
ADD COLUMN     "ref" INTEGER;

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "passwordHash" TEXT,
ADD COLUMN     "photoKey" TEXT,
ADD COLUMN     "username" TEXT;

-- AlterTable
ALTER TABLE "DocumentFile" ADD COLUMN     "source" TEXT;

-- AlterTable
ALTER TABLE "DocumentTemplate" ADD COLUMN     "libraryDocumentId" TEXT;

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "appSeq" INTEGER NOT NULL DEFAULT 3000,
ADD COLUMN     "bookingSeq" INTEGER NOT NULL DEFAULT 1000;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "access" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "inviteExpiresAt" TIMESTAMP(3),
ADD COLUMN     "inviteTokenHash" TEXT,
ADD COLUMN     "lastActiveAt" TIMESTAMP(3),
ADD COLUMN     "workDays" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5]::INTEGER[],
ADD COLUMN     "workEnd" TEXT NOT NULL DEFAULT '17:00',
ADD COLUMN     "workStart" TEXT NOT NULL DEFAULT '09:00';

-- CreateTable
CREATE TABLE "LibraryDocument" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "instructions" TEXT,
    "fileTypes" TEXT NOT NULL DEFAULT 'PDF, JPG, PNG',
    "handledBy" "DocHandledBy" NOT NULL DEFAULT 'AGENCY_COLLECTS',
    "reuseKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LibraryDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UnavailablePeriod" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "UnavailableType" NOT NULL DEFAULT 'LEAVE',
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "allDay" BOOLEAN NOT NULL DEFAULT true,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UnavailablePeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "href" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UnavailablePeriod_userId_startsAt_idx" ON "UnavailablePeriod"("userId", "startsAt");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_idx" ON "Notification"("userId", "readAt");

-- CreateIndex
CREATE UNIQUE INDEX "Application_organizationId_ref_key" ON "Application"("organizationId", "ref");

-- CreateIndex
CREATE INDEX "Booking_consultationAt_idx" ON "Booking"("consultationAt");

-- CreateIndex
CREATE UNIQUE INDEX "Booking_organizationId_ref_key" ON "Booking"("organizationId", "ref");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_username_key" ON "Customer"("username");

-- CreateIndex
CREATE UNIQUE INDEX "User_inviteTokenHash_key" ON "User"("inviteTokenHash");

-- AddForeignKey
ALTER TABLE "DocumentTemplate" ADD CONSTRAINT "DocumentTemplate_libraryDocumentId_fkey" FOREIGN KEY ("libraryDocumentId") REFERENCES "LibraryDocument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryDocument" ADD CONSTRAINT "LibraryDocument_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnavailablePeriod" ADD CONSTRAINT "UnavailablePeriod_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnavailablePeriod" ADD CONSTRAINT "UnavailablePeriod_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Backfill human-readable references (BK-1001…, APP-3001…) for existing rows, oldest first.
UPDATE "Booking" b SET "ref" = 1000 + x.n FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY "organizationId" ORDER BY "createdAt") AS n FROM "Booking"
) x WHERE b.id = x.id;
UPDATE "Application" a SET "ref" = 3000 + x.n FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY "organizationId" ORDER BY "createdAt") AS n FROM "Application"
) x WHERE a.id = x.id;
UPDATE "Organization" o SET
  "bookingSeq" = COALESCE((SELECT MAX("ref") FROM "Booking" WHERE "organizationId" = o.id), 1000),
  "appSeq" = COALESCE((SELECT MAX("ref") FROM "Application" WHERE "organizationId" = o.id), 3000);
ALTER TABLE "Booking" ALTER COLUMN "ref" SET NOT NULL;
ALTER TABLE "Application" ALTER COLUMN "ref" SET NOT NULL;

-- Bookings that already had a salesperson count as assigned when created.
UPDATE "Booking" SET "assignedAt" = "createdAt" WHERE "assignedToId" IS NOT NULL;
UPDATE "Booking" SET "consultationStatus" = 'ATTENDED' WHERE "status" IN ('CONSULTED', 'CONVERTED');
