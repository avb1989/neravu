-- What an owner pays Neravu
ALTER TABLE "Owner" ADD COLUMN "freeUntil" TIMESTAMP(3);
ALTER TABLE "Owner" ADD COLUMN "paidUntil" TIMESTAMP(3);

CREATE TABLE "BillingInvoice" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "months" INTEGER NOT NULL,
    "pgCount" INTEGER NOT NULL,
    "pricePerPg" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "linkUrl" TEXT,
    "paymentId" TEXT,
    "method" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMP(3),

    CONSTRAINT "BillingInvoice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BillingInvoice_paymentId_key" ON "BillingInvoice"("paymentId");
CREATE INDEX "BillingInvoice_ownerId_createdAt_idx" ON "BillingInvoice"("ownerId", "createdAt");
ALTER TABLE "BillingInvoice" ADD CONSTRAINT "BillingInvoice_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
