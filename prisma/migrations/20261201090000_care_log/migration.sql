-- AlterTable
ALTER TABLE "Owner" ADD COLUMN     "careMorning" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "careReport" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "WaInbound" ADD COLUMN     "waFrom" TEXT;

-- AlterTable
ALTER TABLE "ChecklistRun" ADD COLUMN     "tickedAt" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "CareEntry" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "propertyId" TEXT,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "byName" TEXT NOT NULL,
    "staffId" TEXT,
    "source" TEXT NOT NULL DEFAULT 'PORTAL',
    "proof" TEXT NOT NULL DEFAULT 'TAP',
    "amount" INTEGER,
    "vendor" TEXT,
    "billState" TEXT,
    "billAsks" INTEGER NOT NULL DEFAULT 0,
    "photoAsked" BOOLEAN NOT NULL DEFAULT false,
    "reusedPhoto" BOOLEAN NOT NULL DEFAULT false,
    "expenseId" TEXT,
    "serviceLogId" TEXT,
    "jobId" TEXT,
    "prevNextDue" TIMESTAMP(3),
    "prevLastDone" TIMESTAMP(3),
    "assetId" TEXT,
    "assetField" TEXT,
    "prevAssetDate" TIMESTAMP(3),
    "complaintId" TEXT,
    "checklistId" TEXT,
    "period" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CareEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarePhoto" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "sha256" TEXT NOT NULL,
    "phash" TEXT NOT NULL,
    "isBill" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CarePhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PendingCare" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "staffId" TEXT,
    "senderName" TEXT NOT NULL,
    "waFrom" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "mime" TEXT,
    "image" BYTEA,
    "status" TEXT NOT NULL DEFAULT 'ASK',
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PendingCare_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CareNotice" (
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CareNotice_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "CareEntry_ownerId_at_idx" ON "CareEntry"("ownerId", "at");

-- CreateIndex
CREATE INDEX "CareEntry_ownerId_billState_idx" ON "CareEntry"("ownerId", "billState");

-- CreateIndex
CREATE UNIQUE INDEX "CareEntry_checklistId_period_key" ON "CareEntry"("checklistId", "period");

-- CreateIndex
CREATE INDEX "CarePhoto_ownerId_sha256_idx" ON "CarePhoto"("ownerId", "sha256");

-- CreateIndex
CREATE INDEX "CarePhoto_entryId_idx" ON "CarePhoto"("entryId");

-- CreateIndex
CREATE INDEX "PendingCare_waFrom_status_idx" ON "PendingCare"("waFrom", "status");

-- CreateIndex
CREATE INDEX "PendingCare_ownerId_createdAt_idx" ON "PendingCare"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "WaInbound_waFrom_createdAt_idx" ON "WaInbound"("waFrom", "createdAt");

-- AddForeignKey
ALTER TABLE "CareEntry" ADD CONSTRAINT "CareEntry_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarePhoto" ADD CONSTRAINT "CarePhoto_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "CareEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
