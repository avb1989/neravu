-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "roundingPaise" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "PayAmount" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "baseRupees" INTEGER NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "offsetPaise" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "paymentId" INTEGER,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMP(3),

    CONSTRAINT "PayAmount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PayAmount_ownerId_amountPaise_idx" ON "PayAmount"("ownerId", "amountPaise");

-- CreateIndex
CREATE INDEX "PayAmount_ownerId_status_idx" ON "PayAmount"("ownerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PayAmount_tenantId_amountPaise_key" ON "PayAmount"("tenantId", "amountPaise");

-- AddForeignKey
ALTER TABLE "PayAmount" ADD CONSTRAINT "PayAmount_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayAmount" ADD CONSTRAINT "PayAmount_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
