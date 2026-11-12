-- Fixers are reached on WhatsApp only: no more web links for them. Their replies (with a proof photo) go on the ticket.
DROP INDEX IF EXISTS "Complaint_fixerAccessToken_key";
ALTER TABLE "Complaint" DROP COLUMN IF EXISTS "fixerAccessToken";
ALTER TABLE "MaintenanceUpdate" ADD COLUMN "photoMime" TEXT, ADD COLUMN "photo" BYTEA;
