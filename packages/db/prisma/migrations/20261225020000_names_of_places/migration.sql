-- Every name by which people know a settlement: the present one and those it had, or has among
-- neighbours. `bringPlaces` fills the table from packages/db/data before every deployment.

-- In the order in which a search prefers them.
CREATE TYPE "place_name_kind" AS ENUM ('present', 'former', 'local', 'foreign', 'spelling');
CREATE TYPE "place_name_source" AS ENUM ('register', 'geonames', 'wikidata');

CREATE TABLE "settlement_name" (
  "settlement" TEXT NOT NULL,
  "language" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "kind" "place_name_kind" NOT NULL,
  "since" INTEGER,
  "until" INTEGER,
  "source" "place_name_source" NOT NULL,
  "sound" TEXT NOT NULL,

  CONSTRAINT "settlement_name_pkey" PRIMARY KEY ("settlement", "language", "name"),
  CONSTRAINT "settlement_name_language_fits" CHECK ("language" ~ '^[a-z]{2}$'),
  CONSTRAINT "settlement_name_fits" CHECK (char_length("name") BETWEEN 1 AND 100),
  -- Bulgaria is a state again since 1878, and no older year of a name can be relied on.
  CONSTRAINT "settlement_name_years_fit" CHECK (
    "since" BETWEEN 1878 AND 2100 AND "until" BETWEEN 1878 AND 2100
  ),
  CONSTRAINT "settlement_name_years_in_order" CHECK ("since" <= "until"),
  CONSTRAINT "settlement_name_sound_fits" CHECK ("sound" ~ '^[a-z]{1,200}$')
);

CREATE UNIQUE INDEX "settlement_name_one_present" ON "settlement_name"("settlement", "language")
  WHERE "kind" = 'present';
CREATE INDEX "settlement_name_sound_idx" ON "settlement_name"("sound");

ALTER TABLE "settlement_name" ADD CONSTRAINT "settlement_name_settlement_fkey"
  FOREIGN KEY ("settlement") REFERENCES "settlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE settlement_name ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- settlement_name: everybody may read it. A name that turns out to be wrong goes from the list, so
-- the system may delete one. It has nothing to change: a changed name is another row.
GRANT SELECT ON settlement_name TO rodnapamet_app;
CREATE POLICY everybody_sees ON settlement_name FOR SELECT TO rodnapamet_app USING (true);
GRANT SELECT, INSERT, DELETE ON settlement_name TO rodnapamet_system;
CREATE POLICY system_keeps ON settlement_name FOR ALL TO rodnapamet_system USING (true);
