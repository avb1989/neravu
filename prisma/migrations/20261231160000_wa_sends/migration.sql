-- Every WhatsApp message Neravu tried to send (which message, how, ok or not), for the admin's counts and cost estimate. No number, no text.
CREATE TABLE "WaSend" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "flow" TEXT NOT NULL,
  "via" TEXT NOT NULL,
  "template" TEXT,
  "ok" BOOLEAN NOT NULL,
  "reason" TEXT,
  CONSTRAINT "WaSend_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "WaSend_createdAt_idx" ON "WaSend"("createdAt");
CREATE INDEX "WaSend_flow_createdAt_idx" ON "WaSend"("flow", "createdAt");
