-- AlterTable
ALTER TABLE "Owner" ADD COLUMN     "liveAlerts" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "paidBy" TEXT NOT NULL DEFAULT 'CASH';
