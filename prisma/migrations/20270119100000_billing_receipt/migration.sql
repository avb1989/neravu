-- Receipts for what owners pay Neravu: a number and the days covered, set when the payment is confirmed
ALTER TABLE "BillingInvoice" ADD COLUMN "receiptNo" INTEGER;
ALTER TABLE "BillingInvoice" ADD COLUMN "coverFrom" TIMESTAMP(3);
ALTER TABLE "BillingInvoice" ADD COLUMN "coverTo" TIMESTAMP(3);
CREATE UNIQUE INDEX "BillingInvoice_receiptNo_key" ON "BillingInvoice"("receiptNo");
CREATE SEQUENCE "BillingReceiptNo" START 1;
