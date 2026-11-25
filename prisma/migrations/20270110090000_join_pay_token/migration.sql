-- The My PG link a person who already lives here gets on submitting the form
ALTER TABLE "JoinRequest" ADD COLUMN "payToken" TEXT;
CREATE UNIQUE INDEX "JoinRequest_payToken_key" ON "JoinRequest"("payToken");
