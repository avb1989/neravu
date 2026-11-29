-- The bill, invoice or renewal notice (a photo or a PDF) kept with a bill. billId is empty until the person saves it with a bill.
CREATE TABLE "BillDoc" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "billId" TEXT,
    "name" TEXT,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "sha256" TEXT NOT NULL,
    "phash" TEXT,
    "read" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillDoc_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "BillDoc_ownerId_sha256_idx" ON "BillDoc"("ownerId", "sha256");
CREATE INDEX "BillDoc_billId_idx" ON "BillDoc"("billId");

ALTER TABLE "BillDoc" ADD CONSTRAINT "BillDoc_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BillDoc" ADD CONSTRAINT "BillDoc_billId_fkey" FOREIGN KEY ("billId") REFERENCES "Bill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
