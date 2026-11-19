-- The last run of each daily job (reminders, care morning/evening/report/night), for the admin Health page.
CREATE TABLE "JobRun" (
  "name" TEXT NOT NULL,
  "lastAt" TIMESTAMP(3) NOT NULL,
  "ok" BOOLEAN NOT NULL,
  "detail" TEXT,
  "lastOkAt" TIMESTAMP(3),
  CONSTRAINT "JobRun_pkey" PRIMARY KEY ("name")
);
