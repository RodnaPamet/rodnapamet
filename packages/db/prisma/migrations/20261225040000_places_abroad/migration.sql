-- Places beyond today's borders. Instead of a region of Bulgaria they have a land, which the borders
-- of today divide, and instead of its municipality one of the country in which they lie.

-- An older release writes no country. All that it brings lies in Bulgaria.
ALTER TABLE "area" ADD COLUMN "country" TEXT DEFAULT 'BG';

ALTER TABLE "area" DROP CONSTRAINT "area_code_fits", ADD CONSTRAINT "area_code_fits" CHECK (
  CASE "kind"
    -- Named by the address of its page, and in no country, because it can be in several.
    WHEN 'land' THEN "slug" IS NOT DISTINCT FROM "id" AND "part_of" IS NULL AND "country" IS NULL
    -- Our state gives a region three letters, and a municipality those of its region and two digits.
    WHEN 'region' THEN "id" ~ '^[A-Z]{3}$' AND "slug" IS NOT NULL AND "part_of" IS NULL
      AND "country" IS NOT DISTINCT FROM 'BG'
    WHEN 'municipality' THEN "slug" IS NULL AND "part_of" IS NOT NULL AND "country" IS NOT NULL
      AND CASE "country"
        WHEN 'BG' THEN "id" ~ '^[A-Z]{3}[0-9]{2}$' AND "part_of" = left("id", 3)
        -- Each of the other countries counts in its own way, so this is the number in Wikidata.
        ELSE "id" ~ '^Q[1-9][0-9]*$' AND "part_of" !~ '^[A-Z]'
      END
  END
);
ALTER TABLE "area" ADD CONSTRAINT "area_country_fits" CHECK ("country" ~ '^[A-Z]{2}$');
