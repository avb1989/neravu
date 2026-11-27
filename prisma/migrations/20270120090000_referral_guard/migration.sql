-- Referral guard: rewards in days, tied to the payment that earned them, and who paid
ALTER TABLE "Referral" ADD COLUMN "daysGiven" INTEGER NOT NULL DEFAULT 0;
UPDATE "Referral" SET "daysGiven" = "monthsGiven" * 30;
ALTER TABLE "Referral" DROP COLUMN "monthsGiven";
ALTER TABLE "Referral" ADD COLUMN "rewardInvoiceId" TEXT;
ALTER TABLE "Referral" ADD COLUMN "blockedWhy" TEXT;
ALTER TABLE "Referral" ADD COLUMN "revokedAt" TIMESTAMP(3);

ALTER TABLE "BillingInvoice" ADD COLUMN "payerContact" TEXT;
ALTER TABLE "BillingInvoice" ADD COLUMN "payerEmail" TEXT;
ALTER TABLE "BillingInvoice" ADD COLUMN "payerVpa" TEXT;
