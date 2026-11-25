-- A person who already lives in the PG can fill the Join form too: the bed, move-in date, rent and deposit they say they have, for the owner to check.
ALTER TABLE "JoinRequest" ADD COLUMN "existing" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "JoinRequest" ADD COLUMN "bedId" TEXT;
ALTER TABLE "JoinRequest" ADD COLUMN "moveInDate" TIMESTAMP(3);
ALTER TABLE "JoinRequest" ADD COLUMN "claimedRent" INTEGER;
ALTER TABLE "JoinRequest" ADD COLUMN "claimedDeposit" INTEGER;
