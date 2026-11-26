-- A problem reported by a current tenant who is waiting to be confirmed: kept with their form, moved to the tenant when added
ALTER TABLE "Complaint" ADD COLUMN "joinRequestId" TEXT;
CREATE INDEX "Complaint_joinRequestId_idx" ON "Complaint"("joinRequestId");
