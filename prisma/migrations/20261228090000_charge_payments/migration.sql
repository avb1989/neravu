-- Every charge has its own number, and every payment settles exactly one charge.
ALTER TABLE "Charge" ADD COLUMN "chargeNo" SERIAL;
CREATE UNIQUE INDEX "Charge_chargeNo_key" ON "Charge"("chargeNo");
ALTER TABLE "Payment" ADD COLUMN "chargeId" TEXT;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_chargeId_fkey" FOREIGN KEY ("chargeId") REFERENCES "Charge"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Payment_chargeId_idx" ON "Payment"("chargeId");
ALTER TABLE "PaymentClaim" ADD COLUMN "chargeId" TEXT;

-- Earlier payments: tie each to the oldest charge that still has room for it. A payment that was bigger than any one
-- charge (it covered several) stays untied; it is still counted in the balance the old way.
DO $$
DECLARE t RECORD; p RECORD; c RECORD;
BEGIN
  CREATE TEMP TABLE rem (id TEXT PRIMARY KEY, left_amt INTEGER) ON COMMIT DROP;
  FOR t IN SELECT DISTINCT "tenantId" FROM "Payment" WHERE amount > 0 LOOP
    DELETE FROM rem;
    INSERT INTO rem SELECT id, amount FROM "Charge" WHERE "tenantId" = t."tenantId";
    FOR p IN SELECT id, amount FROM "Payment" WHERE "tenantId" = t."tenantId" AND amount > 0 ORDER BY "paidOn", id LOOP
      SELECT r.id INTO c FROM rem r JOIN "Charge" ch ON ch.id = r.id WHERE r.left_amt >= p.amount ORDER BY ch."dueDate", ch."createdAt" LIMIT 1;
      IF FOUND THEN
        UPDATE "Payment" SET "chargeId" = c.id WHERE id = p.id;
        UPDATE rem SET left_amt = left_amt - p.amount WHERE id = c.id;
      END IF;
    END LOOP;
  END LOOP;
END $$;
