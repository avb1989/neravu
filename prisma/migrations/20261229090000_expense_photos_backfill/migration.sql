-- Expenses added from a caretaker's photo (WhatsApp) kept that photo only in the care log when it was not marked as a bill,
-- so the Expenses page showed no photo against them. Give each such expense the first photo of its care entry.
INSERT INTO "ExpenseReceipt" ("expenseId", "mime", "data", "sha256", "phash", "createdAt")
SELECT DISTINCT ON (e."expenseId") e."expenseId", p."mime", p."data", p."sha256", p."phash", p."createdAt"
FROM "CareEntry" e
JOIN "CarePhoto" p ON p."entryId" = e."id"
JOIN "Expense" x ON x."id" = e."expenseId"
WHERE e."expenseId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "ExpenseReceipt" r WHERE r."expenseId" = e."expenseId")
ORDER BY e."expenseId", p."createdAt" ASC, p."id" ASC;
