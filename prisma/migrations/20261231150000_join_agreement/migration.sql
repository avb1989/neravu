-- A Join request records that the person read and accepted the rent agreement (when, and the notice days it said).
ALTER TABLE "JoinRequest" ADD COLUMN "agreementAt" TIMESTAMP(3);
ALTER TABLE "JoinRequest" ADD COLUMN "agreementDays" INTEGER;
