-- Whether a message was also sent as an email
ALTER TABLE "Notification" ADD COLUMN "emailOk" BOOLEAN NOT NULL DEFAULT false;
