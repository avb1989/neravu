-- A property can have its own UPI ID (and QR text) for rent; empty means the owner's main one.
ALTER TABLE "Property" ADD COLUMN IF NOT EXISTS "upiId" TEXT;
ALTER TABLE "Property" ADD COLUMN IF NOT EXISTS "payQr" TEXT;
