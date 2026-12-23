-- Where a Location is (ADR CM-0074): its address and GPS coordinates. Every
-- existing Location starts with none and stays as it is until someone tags
-- it. Touches construction_projects only (ADR-0030).

-- AlterTable
ALTER TABLE "construction_projects"."locations"
    ADD COLUMN "address" TEXT,
    ADD COLUMN "city" TEXT,
    ADD COLUMN "state_code" CHAR(2),
    ADD COLUMN "pincode" CHAR(6),
    ADD COLUMN "latitude" DECIMAL(9,6),
    ADD COLUMN "longitude" DECIMAL(9,6);

-- A Location has its whole address and GPS, or none of it.
ALTER TABLE "construction_projects"."locations" ADD CONSTRAINT "locations_place_check" CHECK (num_nulls("address", "city", "state_code", "pincode", "latitude", "longitude") IN (0, 6));

ALTER TABLE "construction_projects"."locations" ADD CONSTRAINT "locations_coordinates_check" CHECK ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180);
