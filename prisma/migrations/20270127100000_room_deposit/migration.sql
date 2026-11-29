-- What a person pays on joining a room: the deposit (advance) and the part of it they get back. Empty = the PG's own figures (Property.advance / refundableDeposit) apply.
ALTER TABLE "Room" ADD COLUMN "advance" INTEGER;
ALTER TABLE "Room" ADD COLUMN "refundable" INTEGER;
