-- Repairs: three states (OPEN, FIXER_ASSIGNED, CLOSED), a share link per problem, and a saved list of fixers.
UPDATE "Complaint" SET "status" = CASE
  WHEN "status" IN ('ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'ON_HOLD') THEN 'FIXER_ASSIGNED'
  WHEN "status" IN ('COMPLETED', 'RESOLVED') THEN 'CLOSED'
  ELSE 'OPEN' END;

ALTER TABLE "Complaint"
  ADD COLUMN "shareToken" TEXT NOT NULL DEFAULT md5(random()::text || clock_timestamp()::text),
  ADD COLUMN "forwardedAt" TIMESTAMP(3),
  ADD COLUMN "closedByName" TEXT,
  ADD COLUMN "expenseId" TEXT;
CREATE UNIQUE INDEX "Complaint_shareToken_key" ON "Complaint"("shareToken");
CREATE UNIQUE INDEX "Complaint_expenseId_key" ON "Complaint"("expenseId");
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Tickets that already had a fixer keep them as "forwarded", and closed ones keep their closing time.
UPDATE "Complaint" SET "forwardedAt" = COALESCE("updatedAt", "createdAt") WHERE "status" = 'FIXER_ASSIGNED';

CREATE TABLE "Fixer" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "trade" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Fixer_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Fixer_ownerId_phone_key" ON "Fixer"("ownerId", "phone");
ALTER TABLE "Fixer" ADD CONSTRAINT "Fixer_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Fixers already used on tickets become saved fixers.
INSERT INTO "Fixer" ("id", "ownerId", "name", "phone")
SELECT 'fx' || substr(md5(random()::text || c."ownerId" || c."assignedVendorPhone"), 1, 20), c."ownerId", max(c."assignedVendorName"), c."assignedVendorPhone"
FROM "Complaint" c WHERE c."assignedVendorPhone" IS NOT NULL AND c."assignedVendorName" IS NOT NULL
GROUP BY c."ownerId", c."assignedVendorPhone";
