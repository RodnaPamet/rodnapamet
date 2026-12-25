-- The index by which a place is found while somebody types its name: whole, begun or misspelled.
-- `bringPlaces` works it out from the names before every deployment, with the rules of
-- packages/domain/src/search, so nothing in it has to be kept.

-- Letters and their order must be the same on every server: a search for what begins with "zh"
-- asks for all between "zh" and "zh{".
CREATE TABLE "settlement_search" (
  "settlement" TEXT NOT NULL,
  "sound" TEXT COLLATE "C" NOT NULL,
  "before" TEXT NOT NULL,
  "language" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "bones" TEXT COLLATE "C" NOT NULL,
  "nearly" TEXT[] NOT NULL,
  "obscurity" SMALLINT NOT NULL,

  CONSTRAINT "settlement_search_pkey" PRIMARY KEY ("settlement", "sound", "before"),
  CONSTRAINT "settlement_search_sound_fits" CHECK ("sound" ~ '^[a-z]{1,200}$'),
  CONSTRAINT "settlement_search_before_fits" CHECK ("before" ~ '^[a-z]{0,200}$'),
  CONSTRAINT "settlement_search_bones_fit" CHECK ("bones" ~ '^[a-z]{1,200}$'),
  CONSTRAINT "settlement_search_nearly_fits" CHECK (cardinality("nearly") BETWEEN 1 AND 201),
  CONSTRAINT "settlement_search_obscurity_fits" CHECK ("obscurity" BETWEEN 0 AND 100)
);

CREATE INDEX "settlement_search_sound_idx" ON "settlement_search"("sound");
CREATE INDEX "settlement_search_bones_idx" ON "settlement_search"("bones");
-- Without fastupdate the new entries wait in a list that every search reads through. They are only
-- written before a deployment, so they may as well go to their places at once.
CREATE INDEX "settlement_search_nearly_idx" ON "settlement_search" USING GIN ("nearly")
  WITH (fastupdate = off);
CREATE INDEX "settlement_search_settlement_language_name_idx"
  ON "settlement_search"("settlement", "language", "name");

-- A name that leaves the list takes its entries with it.
ALTER TABLE "settlement_search" ADD CONSTRAINT "settlement_search_settlement_language_name_fkey"
  FOREIGN KEY ("settlement", "language", "name")
  REFERENCES "settlement_name"("settlement", "language", "name")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE settlement_search ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- settlement_search: everybody may read it, as they may read the names. The system replaces what
-- differs from the list.
GRANT SELECT ON settlement_search TO rodnapamet_app;
CREATE POLICY everybody_sees ON settlement_search FOR SELECT TO rodnapamet_app USING (true);
GRANT SELECT, INSERT, DELETE ON settlement_search TO rodnapamet_system;
CREATE POLICY system_keeps ON settlement_search FOR ALL TO rodnapamet_system USING (true);

-- settlement_name.sound: the search has its own table now. The version before this one still
-- writes the column, so it only stops being compulsory, and can go once that version runs nowhere.
DROP INDEX "settlement_name_sound_idx";
ALTER TABLE "settlement_name" ALTER COLUMN "sound" DROP NOT NULL;
