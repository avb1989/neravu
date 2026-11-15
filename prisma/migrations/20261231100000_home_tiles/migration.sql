-- The order of the tiles on Home, per person (owner or staff). JSON list of tile ids; null means the default order.
ALTER TABLE "Owner" ADD COLUMN "homeTiles" TEXT;
ALTER TABLE "Staff" ADD COLUMN "homeTiles" TEXT;
