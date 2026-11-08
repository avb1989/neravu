-- What an exact amount is for: a month ("2026-11", the oldest unpaid) or "ALL" (everything owed).
ALTER TABLE "PayAmount" ADD COLUMN "label" TEXT NOT NULL DEFAULT 'ALL';
