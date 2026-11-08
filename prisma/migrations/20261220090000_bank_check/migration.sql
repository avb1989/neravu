-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "bankAmountPaise" INTEGER,
ADD COLUMN     "bankCheckedAt" TIMESTAMP(3),
ADD COLUMN     "bankStatus" TEXT,
ADD COLUMN     "forLabel" TEXT;
