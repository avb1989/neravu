-- Keys Neravu makes for itself (the pair that signs push alerts)
CREATE TABLE "AppKey" (
    "name" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppKey_pkey" PRIMARY KEY ("name")
);
