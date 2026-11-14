-- The admin panel: a few private fields on each owner (stage, note, who onboarded them, paused) and an audit trail.
ALTER TABLE "Owner"
  ADD COLUMN "lastLoginAt" TIMESTAMP(3),
  ADD COLUMN "adminStage" TEXT,
  ADD COLUMN "adminNote" TEXT,
  ADD COLUMN "onboardedBy" TEXT,
  ADD COLUMN "blockedAt" TIMESTAMP(3);

CREATE TABLE "AdminLog" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "action" TEXT NOT NULL,
    "target" TEXT,
    "detail" TEXT,
    "ip" TEXT,
    CONSTRAINT "AdminLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AdminLog_at_idx" ON "AdminLog"("at");
