-- A property's place on Google Maps
ALTER TABLE "Property" ADD COLUMN "mapUrl" TEXT;
ALTER TABLE "Property" ADD COLUMN "lat" DOUBLE PRECISION;
ALTER TABLE "Property" ADD COLUMN "lng" DOUBLE PRECISION;
