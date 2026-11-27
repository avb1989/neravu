-- Payment reminders to owners: each stage goes once for each period of cover
CREATE TABLE "BillingReminder" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "coverEnd" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingReminder_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BillingReminder_ownerId_stage_coverEnd_key" ON "BillingReminder"("ownerId", "stage", "coverEnd");
