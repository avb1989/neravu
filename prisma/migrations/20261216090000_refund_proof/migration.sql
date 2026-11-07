-- CreateTable
CREATE TABLE "RefundProof" (
    "paymentId" INTEGER NOT NULL,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefundProof_pkey" PRIMARY KEY ("paymentId")
);

-- AddForeignKey
ALTER TABLE "RefundProof" ADD CONSTRAINT "RefundProof_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
