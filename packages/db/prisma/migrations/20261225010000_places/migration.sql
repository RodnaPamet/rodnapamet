-- The regions, municipalities and settlements of Bulgaria. `bringPlaces` fills both tables from
-- packages/db/data/places.json before every deployment.

CREATE TYPE "area_kind" AS ENUM ('region', 'municipality');
CREATE TYPE "settlement_kind" AS ENUM (
  'town', 'village', 'monastery', 'hamlet', 'huts', 'resort', 'quarter'
);
CREATE TYPE "settlement_status" AS ENUM ('existing', 'merged', 'abandoned', 'flooded');

CREATE TABLE "area" (
  "id" TEXT NOT NULL,
  "kind" "area_kind" NOT NULL,
  "name" TEXT NOT NULL,
  "name_latin" TEXT NOT NULL,
  "slug" TEXT,
  "part_of" TEXT,

  CONSTRAINT "area_pkey" PRIMARY KEY ("id"),
  -- The state gives a region three letters, and a municipality those of its region and two digits.
  CONSTRAINT "area_code_fits" CHECK (
    CASE "kind"
      WHEN 'region' THEN "id" ~ '^[A-Z]{3}$' AND "slug" IS NOT NULL AND "part_of" IS NULL
      WHEN 'municipality' THEN "id" ~ '^[A-Z]{3}[0-9]{2}$' AND "slug" IS NULL
        AND "part_of" IS NOT NULL AND "part_of" = left("id", 3)
    END
  ),
  CONSTRAINT "area_name_fits" CHECK (char_length("name") BETWEEN 1 AND 100),
  CONSTRAINT "area_name_latin_fits" CHECK (char_length("name_latin") BETWEEN 1 AND 100),
  CONSTRAINT "area_slug_fits" CHECK ("slug" ~ '^[a-z]+(-[a-z]+)*$')
);

CREATE UNIQUE INDEX "area_slug_key" ON "area"("slug");
CREATE INDEX "area_part_of_idx" ON "area"("part_of");

ALTER TABLE "area" ADD CONSTRAINT "area_part_of_fkey"
  FOREIGN KEY ("part_of") REFERENCES "area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "settlement" (
  "id" TEXT NOT NULL,
  "ekatte" TEXT,
  "name" TEXT NOT NULL,
  "name_latin" TEXT NOT NULL,
  "kind" "settlement_kind" NOT NULL,
  "status" "settlement_status" NOT NULL,
  "municipality" TEXT,
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "merged_into" TEXT,

  CONSTRAINT "settlement_pkey" PRIMARY KEY ("id"),
  -- A number that people read in the address of a page.
  CONSTRAINT "settlement_id_fits" CHECK ("id" ~ '^[1-9][0-9]{0,5}$'),
  CONSTRAINT "settlement_ekatte_fits" CHECK ("ekatte" ~ '^[0-9]{5}$'),
  CONSTRAINT "settlement_name_fits" CHECK (char_length("name") BETWEEN 1 AND 100),
  CONSTRAINT "settlement_name_latin_fits" CHECK (char_length("name_latin") BETWEEN 1 AND 100),
  CONSTRAINT "settlement_point_is_whole" CHECK (("latitude" IS NULL) = ("longitude" IS NULL)),
  CONSTRAINT "settlement_point_fits" CHECK (
    "latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180
  ),
  -- Places that are gone, or beyond the border of today, may lack one of these.
  CONSTRAINT "settlement_existing_is_found" CHECK (
    "status" <> 'existing' OR ("municipality" IS NOT NULL AND "latitude" IS NOT NULL)
  ),
  CONSTRAINT "settlement_merged_into_another" CHECK (
    ("status" = 'merged') = ("merged_into" IS NOT NULL) AND "merged_into" IS DISTINCT FROM "id"
  )
);

CREATE UNIQUE INDEX "settlement_ekatte_key" ON "settlement"("ekatte");
CREATE INDEX "settlement_municipality_idx" ON "settlement"("municipality");
CREATE INDEX "settlement_merged_into_idx" ON "settlement"("merged_into");

ALTER TABLE "settlement" ADD CONSTRAINT "settlement_municipality_fkey"
  FOREIGN KEY ("municipality") REFERENCES "area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "settlement" ADD CONSTRAINT "settlement_merged_into_fkey"
  FOREIGN KEY ("merged_into") REFERENCES "settlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE area ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE settlement ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- area, settlement: everybody may read them. Nothing deletes one, because pages, archives and roles
-- are about it.
GRANT SELECT ON area, settlement TO rodnapamet_app;
CREATE POLICY everybody_sees ON area FOR SELECT TO rodnapamet_app USING (true);
CREATE POLICY everybody_sees ON settlement FOR SELECT TO rodnapamet_app USING (true);
GRANT SELECT, INSERT, UPDATE ON area, settlement TO rodnapamet_system;
CREATE POLICY system_keeps ON area FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY system_keeps ON settlement FOR ALL TO rodnapamet_system USING (true);

-- A steward looks after a settlement that is in the list.
CREATE INDEX "role_grant_settlement_idx" ON "role_grant"("settlement");
ALTER TABLE "role_grant" ADD CONSTRAINT "role_grant_settlement_fkey"
  FOREIGN KEY ("settlement") REFERENCES "settlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
