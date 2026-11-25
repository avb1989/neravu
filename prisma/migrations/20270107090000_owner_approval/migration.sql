-- New sign-ups wait for approval from the person who runs Neravu. Every account that exists today stays approved.
ALTER TABLE "Owner" ADD COLUMN "approvalStatus" TEXT NOT NULL DEFAULT 'APPROVED';
ALTER TABLE "Owner" ADD COLUMN "approvedAt" TIMESTAMP(3);
