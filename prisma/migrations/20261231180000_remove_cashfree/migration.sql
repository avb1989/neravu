-- Cashfree is no longer offered. Owners who had picked it go back to direct UPI (or "I collect myself" if they have no UPI ID),
-- their saved Cashfree credentials are erased, and the columns are dropped.
UPDATE "Owner"
SET "paymentMode" = CASE WHEN "upiId" IS NOT NULL AND "upiId" <> '' THEN 'UPI' ELSE 'NONE' END
WHERE "paymentMode" = 'CASHFREE';

ALTER TABLE "Owner" DROP COLUMN "cashfreeAppId";
ALTER TABLE "Owner" DROP COLUMN "cashfreeSecretEnc";
ALTER TABLE "Owner" DROP COLUMN "cashfreeEnv";
ALTER TABLE "Owner" DROP COLUMN "cashfreeEnabled";
