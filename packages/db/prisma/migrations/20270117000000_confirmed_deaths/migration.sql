-- One of us confirms that somebody in an item has died, and only then can everybody read the name. ADR 0064.

-- It is doubtful again when somebody changes the name or the years: see tell_mention_anew().

-- Whose death nobody but the contributor has told us of.
CREATE INDEX "person_mention_waits_for_a_second_word" ON "person_mention"("id")
  WHERE "declared" = 'deceased' AND "confirmed_by" IS NULL;
