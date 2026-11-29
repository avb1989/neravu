-- The billing period of a bill's latest invoice (read from a bill photo, or typed). Both empty when not known.
ALTER TABLE "Bill" ADD COLUMN "periodStart" TIMESTAMP(3);
ALTER TABLE "Bill" ADD COLUMN "periodEnd" TIMESTAMP(3);
