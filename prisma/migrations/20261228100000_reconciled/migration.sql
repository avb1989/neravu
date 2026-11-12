-- A receipt goes to the tenant only after the payment is reconciled (confirmed). Record when and how.
ALTER TABLE "Payment" ADD COLUMN "reconciledAt" TIMESTAMP(3), ADD COLUMN "reconciledBy" TEXT;
-- Payments that are already confirmed by one of the old routes, or whose receipt was already sent.
UPDATE "Payment" SET "reconciledAt" = COALESCE("receiptAt", "createdAt"),
  "reconciledBy" = CASE
    WHEN "externalId" LIKE 'rzp:%' OR "externalId" LIKE 'cf:%' THEN 'gateway'
    WHEN "externalId" LIKE 'bank:%' THEN 'bank alert'
    WHEN "bankStatus" IN ('MATCHED', 'MORE') THEN 'bank check'
    WHEN "method" = 'CASH' AND "handedOverAt" IS NOT NULL THEN 'cash handover'
    WHEN "method" = 'CASH' AND "recordedByStaffId" IS NULL THEN 'owner'
    ELSE 'earlier'
  END
WHERE amount > 0 AND (
  "externalId" LIKE 'rzp:%' OR "externalId" LIKE 'cf:%' OR "externalId" LIKE 'bank:%'
  OR "bankStatus" IN ('MATCHED', 'MORE')
  OR ("method" = 'CASH' AND ("handedOverAt" IS NOT NULL OR "recordedByStaffId" IS NULL))
  OR "receiptStatus" = 'SENT'
);
