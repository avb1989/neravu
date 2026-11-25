-- A waiting current tenant can say in My PG that they plan to leave
ALTER TABLE "JoinRequest" ADD COLUMN "leaveDate" TIMESTAMP(3), ADD COLUMN "leaveNote" TEXT;
