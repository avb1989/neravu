ALTER TABLE "Owner" ADD COLUMN "maintenanceApprovalLimit" INTEGER NOT NULL DEFAULT 5000;
ALTER TABLE "Complaint"
  ADD COLUMN "fixerAccessToken" TEXT,
  ADD COLUMN "approvalStatus" TEXT NOT NULL DEFAULT 'NOT_REQUIRED';
CREATE UNIQUE INDEX "Complaint_fixerAccessToken_key" ON "Complaint"("fixerAccessToken");
CREATE TABLE "MaintenanceUpdate" (
  "id" TEXT NOT NULL,
  "complaintId" TEXT NOT NULL,
  "authorName" TEXT NOT NULL,
  "authorRole" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "status" TEXT,
  "tenantVisible" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MaintenanceUpdate_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "MaintenanceUpdate_complaintId_createdAt_idx" ON "MaintenanceUpdate"("complaintId", "createdAt");
ALTER TABLE "MaintenanceUpdate" ADD CONSTRAINT "MaintenanceUpdate_complaintId_fkey"
  FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;
