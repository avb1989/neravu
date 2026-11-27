-- Bill reminders: each stage goes once for each due date
CREATE TABLE "BillReminder" (
    "id" TEXT NOT NULL,
    "billId" TEXT NOT NULL,
    "due" TIMESTAMP(3) NOT NULL,
    "stage" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillReminder_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BillReminder_billId_due_stage_key" ON "BillReminder"("billId", "due", "stage");
ALTER TABLE "BillReminder" ADD CONSTRAINT "BillReminder_billId_fkey" FOREIGN KEY ("billId") REFERENCES "Bill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
