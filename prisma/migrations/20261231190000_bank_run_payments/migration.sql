-- Which bank check judged a payment, and how many payments a check could not judge (their day was not in the statement).
ALTER TABLE "BankCheckRun" ADD COLUMN "outside" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Payment" ADD COLUMN "bankRunId" TEXT;
CREATE INDEX "Payment_bankRunId_idx" ON "Payment"("bankRunId");
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_bankRunId_fkey" FOREIGN KEY ("bankRunId") REFERENCES "BankCheckRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;
