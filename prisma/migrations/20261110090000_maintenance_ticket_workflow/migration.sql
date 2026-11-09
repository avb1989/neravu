-- Maintenance ticket lifecycle, proactive reporting, notification preference and evidence.
ALTER TABLE "Complaint"
  ADD COLUMN "notificationPreference" TEXT NOT NULL DEFAULT 'ALL_UPDATES',
  ADD COLUMN "audioMime" TEXT,
  ADD COLUMN "audio" BYTEA,
  ADD COLUMN "transcript" TEXT,
  ADD COLUMN "translatedTranscript" TEXT,
  ADD COLUMN "transcriptLanguage" TEXT,
  ADD COLUMN "translatedLanguage" TEXT,
  ADD COLUMN "assignedStaffId" TEXT,
  ADD COLUMN "assignedVendorName" TEXT,
  ADD COLUMN "assignedVendorPhone" TEXT,
  ADD COLUMN "scheduledAt" TIMESTAMP(3),
  ADD COLUMN "estimatedCost" INTEGER,
  ADD COLUMN "actualCost" INTEGER,
  ADD COLUMN "completionNote" TEXT,
  ADD COLUMN "completedAt" TIMESTAMP(3),
  ADD COLUMN "resolvedAt" TIMESTAMP(3),
  ADD COLUMN "reportedByStaffId" TEXT,
  ADD COLUMN "reportedByName" TEXT,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "Complaint_ownerId_source_createdAt_idx" ON "Complaint"("ownerId", "source", "createdAt");
CREATE INDEX "Complaint_assignedStaffId_status_idx" ON "Complaint"("assignedStaffId", "status");

-- Existing OWNER and TENANT values remain valid; CARETAKER is used for proactive reports.
