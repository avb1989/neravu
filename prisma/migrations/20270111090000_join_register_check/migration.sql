-- Who checked a current tenant's figures against the register, when and how; the confirmed figures; the batch (for a short undo)
ALTER TABLE "JoinRequest" ADD COLUMN "checkedBy" TEXT, ADD COLUMN "checkedAt" TIMESTAMP(3), ADD COLUMN "checkMethod" TEXT, ADD COLUMN "confirmedRent" INTEGER, ADD COLUMN "confirmedDeposit" INTEGER, ADD COLUMN "batchId" TEXT;
CREATE INDEX "JoinRequest_batchId_idx" ON "JoinRequest"("batchId");
