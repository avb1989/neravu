-- Notice period (days) as an owner setting; what each tenant last agreed to; and early move-outs with their reason.
ALTER TABLE "Owner" ADD COLUMN "noticeDays" INTEGER NOT NULL DEFAULT 30;
ALTER TABLE "Tenant" ADD COLUMN "agreementDays" INTEGER;
ALTER TABLE "Tenant" ADD COLUMN "agreementAcceptedAt" TIMESTAMP(3);

CREATE TABLE "NoticeOverride" (
  "id" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "moveOut" DATE NOT NULL,
  "earliest" DATE NOT NULL,
  "days" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "byName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NoticeOverride_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "NoticeOverride_tenantId_idx" ON "NoticeOverride"("tenantId");
ALTER TABLE "NoticeOverride" ADD CONSTRAINT "NoticeOverride_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
