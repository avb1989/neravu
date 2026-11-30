-- One bill received for a billing period. It counts in the months of that period whether it is paid yet or not; "paid" means expenseId is set.
CREATE TABLE "BillInvoice" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "billId" TEXT NOT NULL,
    "docId" TEXT,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "amount" INTEGER NOT NULL,
    "expenseId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillInvoice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BillInvoice_expenseId_key" ON "BillInvoice"("expenseId");
CREATE UNIQUE INDEX "BillInvoice_billId_periodStart_periodEnd_key" ON "BillInvoice"("billId", "periodStart", "periodEnd");
CREATE INDEX "BillInvoice_ownerId_periodStart_idx" ON "BillInvoice"("ownerId", "periodStart");

ALTER TABLE "BillInvoice" ADD CONSTRAINT "BillInvoice_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BillInvoice" ADD CONSTRAINT "BillInvoice_billId_fkey" FOREIGN KEY ("billId") REFERENCES "Bill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BillInvoice" ADD CONSTRAINT "BillInvoice_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Bills that were already saved with a billing period and an amount (and never paid) now count in that period too.
INSERT INTO "BillInvoice" ("id", "ownerId", "billId", "periodStart", "periodEnd", "amount")
SELECT gen_random_uuid()::text, b."ownerId", b."id", b."periodStart", b."periodEnd", b."amount"
FROM "Bill" b
WHERE b."periodStart" IS NOT NULL AND b."periodEnd" IS NOT NULL AND b."amount" > 0
  AND NOT EXISTS (SELECT 1 FROM "Expense" e WHERE e."billId" = b."id");
