-- CreateTable
CREATE TABLE "DayTask" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "day" TIMESTAMP(3) NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "ref" TEXT,
    "params" JSONB NOT NULL DEFAULT '{}',
    "priority" INTEGER NOT NULL DEFAULT 2,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "carried" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "doneAt" TIMESTAMP(3),
    "doneBy" TEXT,
    "skipReason" TEXT,
    "skipNote" TEXT,
    "skippedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DayTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DayTask_ownerId_day_idx" ON "DayTask"("ownerId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "DayTask_ownerId_day_key_key" ON "DayTask"("ownerId", "day", "key");

-- AddForeignKey
ALTER TABLE "DayTask" ADD CONSTRAINT "DayTask_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
