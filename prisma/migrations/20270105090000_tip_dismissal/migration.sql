-- "Not now" on a PG Tip: hidden for a while, per tip.
CREATE TABLE "TipDismissal" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "until" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TipDismissal_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TipDismissal_ownerId_key_key" ON "TipDismissal"("ownerId", "key");
ALTER TABLE "TipDismissal" ADD CONSTRAINT "TipDismissal_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
