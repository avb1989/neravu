-- One account, several roles: CARETAKER, MANAGER, ACCOUNTANT, CO_OWNER (comma separated). Everyone so far is a caretaker.
ALTER TABLE "Staff" ADD COLUMN "roles" TEXT NOT NULL DEFAULT 'CARETAKER';
