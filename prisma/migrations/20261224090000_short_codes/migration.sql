-- Shorter IDs: no leading zeros. O43, P40, tenant O43-P40-T302.
UPDATE "Tenant" t SET "code" = 'O' || o."ownerNo"::text || '-P' || p."propertyNo"::text || '-T' || t."tenantNo"::text
FROM "Owner" o, "Property" p WHERE o.id = t."ownerId" AND p.id = t."propertyId";
CREATE OR REPLACE FUNCTION "tenant_set_code"() RETURNS trigger AS $$
DECLARE o_no INTEGER; p_no INTEGER;
BEGIN
  SELECT "ownerNo" INTO o_no FROM "Owner" WHERE id = NEW."ownerId";
  SELECT "propertyNo" INTO p_no FROM "Property" WHERE id = NEW."propertyId";
  NEW."code" := 'O' || o_no::text || '-P' || p_no::text || '-T' || NEW."tenantNo"::text;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
