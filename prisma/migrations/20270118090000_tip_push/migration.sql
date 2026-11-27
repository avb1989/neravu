-- When each PG tip was last sent as a phone alert (every 3 days at most; the wording rotates)
CREATE TABLE "TipPush" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "tipId" TEXT NOT NULL,
    "lastAt" TIMESTAMP(3) NOT NULL,
    "sends" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "TipPush_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TipPush_ownerId_tipId_key" ON "TipPush"("ownerId", "tipId");
CREATE INDEX "TipPush_ownerId_idx" ON "TipPush"("ownerId");
