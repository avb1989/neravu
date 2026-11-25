-- One person can claim a bed: while a request from someone who already lives here is waiting, no other waiting request can choose the same bed.
CREATE UNIQUE INDEX "JoinRequest_waiting_bed_key" ON "JoinRequest"("bedId") WHERE "existing" = true AND "status" = 'PENDING' AND "bedId" IS NOT NULL;
