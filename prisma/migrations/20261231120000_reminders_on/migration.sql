-- Rent reminders are on by default, for new owners and for every owner who had them off.
-- Those switched on here see a one-time note on Home (and can turn them off in Settings).
ALTER TABLE "Owner" ALTER COLUMN "autoReminders" SET DEFAULT true;
ALTER TABLE "Owner" ADD COLUMN "remindersTurnedOn" BOOLEAN NOT NULL DEFAULT false;
UPDATE "Owner" SET "autoReminders" = true, "remindersTurnedOn" = true WHERE "autoReminders" = false;
