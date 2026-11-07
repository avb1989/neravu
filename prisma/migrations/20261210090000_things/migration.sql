-- AlterTable
ALTER TABLE "RecurringJob" ADD COLUMN     "amcUntil" TIMESTAMP(3),
ADD COLUMN     "kind" TEXT,
ADD COLUMN     "location" TEXT,
ADD COLUMN     "warrantyUntil" TIMESTAMP(3);

-- What each existing regular job is, from its title (English titles; others stay unset).
UPDATE "RecurringJob" SET "kind" = CASE
  WHEN "title" ~* '\mRO\M|purifier|water filter' THEN 'RO'
  WHEN "title" ~* 'sump' THEN 'SUMP'
  WHEN "title" ~* 'tank' THEN 'TANK'
  WHEN "title" ~* 'geyser|water heater' THEN 'GEYSER'
  WHEN "title" ~* '\mAC\M|air ?condition' THEN 'AC'
  WHEN "title" ~* 'washing' THEN 'WASHER'
  WHEN "title" ~* 'fridge|refrigerator' THEN 'FRIDGE'
  WHEN "title" ~* 'lift|elevator' THEN 'LIFT'
  WHEN "title" ~* 'generator|genset|inverter' THEN 'GENSET'
  WHEN "title" ~* 'pump|motor' THEN 'PUMP'
  WHEN "title" ~* 'extinguisher|fire' THEN 'EXTINGUISHER'
  WHEN "title" ~* 'cctv|camera' THEN 'CCTV'
  WHEN "title" ~* 'pest|termite' THEN 'PEST'
  WHEN "title" ~* 'deep clean' THEN 'DEEPCLEAN'
  ELSE NULL END
WHERE "kind" IS NULL;

-- Equipment becomes part of the matching thing (same owner, same kind, same PG), or a thing of its own.
CREATE TEMP TABLE asset_merge AS
SELECT DISTINCT ON (a."id") a."id" AS aid, j."id" AS jid
FROM "Asset" a
JOIN "RecurringJob" j
  ON j."ownerId" = a."ownerId"
 AND j."kind" = CASE WHEN a."kind" = 'INVERTER' THEN 'GENSET' ELSE a."kind" END
 AND a."kind" <> 'OTHER'
 AND (j."propertyId" IS NOT DISTINCT FROM a."propertyId" OR j."propertyId" IS NULL OR a."propertyId" IS NULL)
ORDER BY a."id", j."createdAt";

UPDATE "RecurringJob" j SET
  "warrantyUntil" = COALESCE(j."warrantyUntil", a."warrantyUntil"),
  "amcUntil" = COALESCE(j."amcUntil", a."amcUntil"),
  "location" = COALESCE(j."location", a."location"),
  "vendorName" = COALESCE(j."vendorName", a."vendorName"),
  "vendorPhone" = COALESCE(j."vendorPhone", a."vendorPhone")
FROM asset_merge m JOIN "Asset" a ON a."id" = m.aid
WHERE j."id" = m.jid;

UPDATE "CareEntry" e SET "jobId" = m.jid FROM asset_merge m WHERE e."assetId" = m.aid AND e."jobId" IS NULL;

INSERT INTO "RecurringJob" ("id", "ownerId", "propertyId", "title", "everyDays", "nextDue", "active", "category", "vendorName", "vendorPhone", "remindDays", "notes", "kind", "location", "warrantyUntil", "amcUntil", "createdAt")
SELECT a."id", a."ownerId", a."propertyId", a."name", 0, date_trunc('day', now()), true,
  CASE
    WHEN a."kind" IN ('RO', 'PUMP') THEN 'WATER'
    WHEN a."kind" IN ('GEYSER', 'AC', 'FRIDGE', 'WASHER') THEN 'APPLIANCE'
    WHEN a."kind" IN ('GENSET', 'INVERTER') THEN 'ELECTRICAL'
    WHEN a."kind" IN ('EXTINGUISHER', 'CCTV') THEN 'SAFETY'
    WHEN a."kind" = 'LIFT' THEN 'BUILDING'
    ELSE 'OTHER' END,
  a."vendorName", a."vendorPhone", 0, a."notes",
  CASE WHEN a."kind" = 'INVERTER' THEN 'GENSET' WHEN a."kind" = 'OTHER' THEN NULL ELSE a."kind" END,
  a."location", a."warrantyUntil", a."amcUntil", a."createdAt"
FROM "Asset" a
WHERE a."id" NOT IN (SELECT aid FROM asset_merge);

UPDATE "CareEntry" SET "jobId" = "assetId" WHERE "assetId" IS NOT NULL AND "jobId" IS NULL;

DROP TABLE asset_merge;
