-- Gender of a tenant and of someone who filled the Join form: MALE, FEMALE or OTHER (empty for older tenants).
ALTER TABLE "Tenant" ADD COLUMN "gender" TEXT;
ALTER TABLE "JoinRequest" ADD COLUMN "gender" TEXT;
