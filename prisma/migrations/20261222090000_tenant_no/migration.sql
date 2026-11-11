-- Every tenant gets a number that is unique across all of Neravu (one counter, never reused).
CREATE SEQUENCE "Tenant_tenantNo_seq";
ALTER TABLE "Tenant" ADD COLUMN "tenantNo" INTEGER;

-- Existing tenants are numbered in the order they were added.
WITH n AS (SELECT id, row_number() OVER (ORDER BY "createdAt", id) AS rn FROM "Tenant")
UPDATE "Tenant" t SET "tenantNo" = n.rn FROM n WHERE t.id = n.id;

SELECT setval('"Tenant_tenantNo_seq"', COALESCE((SELECT MAX("tenantNo") FROM "Tenant"), 0) + 1, false);
ALTER TABLE "Tenant" ALTER COLUMN "tenantNo" SET DEFAULT nextval('"Tenant_tenantNo_seq"');
ALTER TABLE "Tenant" ALTER COLUMN "tenantNo" SET NOT NULL;
ALTER SEQUENCE "Tenant_tenantNo_seq" OWNED BY "Tenant"."tenantNo";
CREATE UNIQUE INDEX "Tenant_tenantNo_key" ON "Tenant"("tenantNo");
