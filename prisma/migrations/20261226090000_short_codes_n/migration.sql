-- The earlier short-ID migration did not touch existing tenants (a trigger freezes each tenant's ID). Rewrite them now:
-- zeros removed, owner letter N. Each tenant keeps his own owner, property and number.
ALTER TABLE "Tenant" DISABLE TRIGGER "tenant_keep_code_trg";
UPDATE "Tenant" SET "code" = regexp_replace("code", '^[NO]0*(\d+)-P0*(\d+)-T0*(\d+)$', 'N\1-P\2-T\3') WHERE "code" ~ '^[NO]\d+-P\d+-T\d+$';
ALTER TABLE "Tenant" ENABLE TRIGGER "tenant_keep_code_trg";
CREATE OR REPLACE FUNCTION "tenant_set_code"() RETURNS trigger AS $$
DECLARE o_no INTEGER; p_no INTEGER;
BEGIN
  SELECT "ownerNo" INTO o_no FROM "Owner" WHERE id = NEW."ownerId";
  SELECT "propertyNo" INTO p_no FROM "Property" WHERE id = NEW."propertyId";
  NEW."code" := 'N' || o_no::text || '-P' || p_no::text || '-T' || NEW."tenantNo"::text;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
