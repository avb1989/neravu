-- The advance a tenant pays on joining, and the part of it that is refundable (per property).
ALTER TABLE "Property" ADD COLUMN IF NOT EXISTS "advance" INTEGER;
ALTER TABLE "Property" ADD COLUMN IF NOT EXISTS "refundableDeposit" INTEGER;
