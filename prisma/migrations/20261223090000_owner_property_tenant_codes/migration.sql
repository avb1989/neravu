-- Owner and property numbers: one counter each for all of Neravu, never reused.
CREATE SEQUENCE "Owner_ownerNo_seq";
ALTER TABLE "Owner" ADD COLUMN "ownerNo" INTEGER;
WITH n AS (SELECT id, row_number() OVER (ORDER BY "createdAt", id) AS rn FROM "Owner")
UPDATE "Owner" o SET "ownerNo" = n.rn FROM n WHERE o.id = n.id;
SELECT setval('"Owner_ownerNo_seq"', COALESCE((SELECT MAX("ownerNo") FROM "Owner"), 0) + 1, false);
ALTER TABLE "Owner" ALTER COLUMN "ownerNo" SET DEFAULT nextval('"Owner_ownerNo_seq"');
ALTER TABLE "Owner" ALTER COLUMN "ownerNo" SET NOT NULL;
ALTER SEQUENCE "Owner_ownerNo_seq" OWNED BY "Owner"."ownerNo";
CREATE UNIQUE INDEX "Owner_ownerNo_key" ON "Owner"("ownerNo");

CREATE SEQUENCE "Property_propertyNo_seq";
ALTER TABLE "Property" ADD COLUMN "propertyNo" INTEGER;
WITH n AS (SELECT id, row_number() OVER (ORDER BY "createdAt", id) AS rn FROM "Property")
UPDATE "Property" p SET "propertyNo" = n.rn FROM n WHERE p.id = n.id;
SELECT setval('"Property_propertyNo_seq"', COALESCE((SELECT MAX("propertyNo") FROM "Property"), 0) + 1, false);
ALTER TABLE "Property" ALTER COLUMN "propertyNo" SET DEFAULT nextval('"Property_propertyNo_seq"');
ALTER TABLE "Property" ALTER COLUMN "propertyNo" SET NOT NULL;
ALTER SEQUENCE "Property_propertyNo_seq" OWNED BY "Property"."propertyNo";
CREATE UNIQUE INDEX "Property_propertyNo_key" ON "Property"("propertyNo");

-- A tenant's ID is owner + property + his own number, set when he is added and never changed afterwards.
ALTER TABLE "Tenant" ADD COLUMN "code" TEXT NOT NULL DEFAULT '';
UPDATE "Tenant" t SET "code" = 'O' || lpad(o."ownerNo"::text, 4, '0') || '-P' || lpad(p."propertyNo"::text, 4, '0') || '-T' || lpad(t."tenantNo"::text, 6, '0')
FROM "Owner" o, "Property" p WHERE o.id = t."ownerId" AND p.id = t."propertyId";
CREATE UNIQUE INDEX "Tenant_code_key" ON "Tenant"("code");

CREATE FUNCTION "tenant_set_code"() RETURNS trigger AS $$
DECLARE o_no INTEGER; p_no INTEGER;
BEGIN
  SELECT "ownerNo" INTO o_no FROM "Owner" WHERE id = NEW."ownerId";
  SELECT "propertyNo" INTO p_no FROM "Property" WHERE id = NEW."propertyId";
  NEW."code" := 'O' || lpad(o_no::text, 4, '0') || '-P' || lpad(p_no::text, 4, '0') || '-T' || lpad(NEW."tenantNo"::text, 6, '0');
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER "tenant_set_code_trg" BEFORE INSERT ON "Tenant" FOR EACH ROW EXECUTE FUNCTION "tenant_set_code"();
-- The code never changes: an update that tries to change it keeps the old one.
CREATE FUNCTION "tenant_keep_code"() RETURNS trigger AS $$
BEGIN
  NEW."code" := OLD."code";
  NEW."tenantNo" := OLD."tenantNo";
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "tenant_keep_code_trg" BEFORE UPDATE ON "Tenant" FOR EACH ROW EXECUTE FUNCTION "tenant_keep_code"();
