-- Bills and renewals: things the PG pays again and again
CREATE TABLE "Bill" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "propertyId" TEXT,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "amount" INTEGER NOT NULL DEFAULT 0,
    "everyMonths" INTEGER NOT NULL DEFAULT 1,
    "nextDue" TIMESTAMP(3) NOT NULL,
    "remindDays" INTEGER NOT NULL DEFAULT 7,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "note" TEXT,
    "lastPaidOn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Bill_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Bill_ownerId_status_nextDue_idx" ON "Bill"("ownerId", "status", "nextDue");
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Expense" ADD COLUMN "billId" TEXT;
ALTER TABLE "Expense" ADD COLUMN "coverFrom" TIMESTAMP(3);
ALTER TABLE "Expense" ADD COLUMN "coverTo" TIMESTAMP(3);
CREATE INDEX "Expense_billId_idx" ON "Expense"("billId");
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_billId_fkey" FOREIGN KEY ("billId") REFERENCES "Bill"("id") ON DELETE SET NULL ON UPDATE CASCADE;
