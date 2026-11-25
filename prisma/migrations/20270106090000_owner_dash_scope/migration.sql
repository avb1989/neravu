-- Which properties the owner last chose to see on the Owner dashboard (a JSON list of property ids; empty or missing means all).
ALTER TABLE "Owner" ADD COLUMN "dashScope" TEXT;
