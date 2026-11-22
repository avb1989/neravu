-- Admin can switch on a "Pay in your UPI app" button on the tenant's pay page (opens any UPI app with the amount filled in).
ALTER TABLE "Owner" ADD COLUMN "upiAppLink" BOOLEAN NOT NULL DEFAULT false;
