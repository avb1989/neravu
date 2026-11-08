-- CreateTable
CREATE TABLE "BankCheckRun" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "periodFrom" TIMESTAMP(3) NOT NULL,
    "periodTo" TIMESTAMP(3) NOT NULL,
    "fileName" TEXT NOT NULL,
    "checked" INTEGER NOT NULL,
    "matched" INTEGER NOT NULL,
    "addedRupees" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankCheckRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BankCheckRun_ownerId_createdAt_idx" ON "BankCheckRun"("ownerId", "createdAt");

-- AddForeignKey
ALTER TABLE "BankCheckRun" ADD CONSTRAINT "BankCheckRun_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
