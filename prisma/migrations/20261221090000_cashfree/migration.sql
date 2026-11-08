-- AlterTable
ALTER TABLE "Owner" ADD COLUMN     "cashfreeAppId" TEXT,
ADD COLUMN     "cashfreeEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "cashfreeEnv" TEXT NOT NULL DEFAULT 'TEST',
ADD COLUMN     "cashfreeSecretEnc" TEXT;
