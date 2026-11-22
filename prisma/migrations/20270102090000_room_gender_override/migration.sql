-- Keeps a note when a tenant is put in a room meant for the other gender.
CREATE TABLE "RoomGenderOverride" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "roomNumber" TEXT NOT NULL,
    "roomGender" TEXT NOT NULL,
    "tenantGender" TEXT NOT NULL,
    "byName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RoomGenderOverride_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "RoomGenderOverride_tenantId_idx" ON "RoomGenderOverride"("tenantId");
ALTER TABLE "RoomGenderOverride" ADD CONSTRAINT "RoomGenderOverride_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
