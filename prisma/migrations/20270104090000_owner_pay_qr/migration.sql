-- The owner's own UPI QR code (the text inside it, upi://pay?...). Tenants see it on their pay page.
ALTER TABLE "Owner" ADD COLUMN "payQr" TEXT;
