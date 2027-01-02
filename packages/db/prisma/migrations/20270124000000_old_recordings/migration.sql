-- When we brought a file over from the old site. Nothing if its contributor has sent it. Members cannot write it,
-- because what is brought does not count against the space that they have.
ALTER TABLE "archive_file" ADD COLUMN "brought_at" TIMESTAMPTZ(3);

-- Nobody can send a film. Those of the old site stay what they are, and everybody else only hears them.
ALTER TABLE "archive_file" DROP CONSTRAINT "archive_file_type_is_one",
  ADD CONSTRAINT "archive_file_type_is_one" CHECK (
    "type" ~ '^(application|audio|image)/[a-z0-9.+-]{1,60}$'
      OR ("type" IN ('video/mp4', 'video/quicktime') AND "brought_at" IS NOT NULL)
  );

-- The import writes drafts of whoever recorded them. Everything else about them stays for their contributor to say.
GRANT INSERT (id, member_id, kind, state, title, description, dated, date_edtf, earliest, latest, calendar, calendar_by,
  language, interview, story, begun_at, changed_at) ON archive_item TO rodnapamet_system;
CREATE POLICY system_brings_drafts ON archive_item AS RESTRICTIVE FOR INSERT TO rodnapamet_system
  WITH CHECK (state = 'draft');
GRANT INSERT ON archive_item_settlement TO rodnapamet_system;
GRANT INSERT (id, item_id, member_id, position, age, relation, shown_as) ON speaker TO rodnapamet_system;
GRANT INSERT (id, item_id, member_id, position, type, size, fingerprint, state, begun_at, touched_at, arrived_at,
  brought_at) ON archive_file TO rodnapamet_system;
-- It is looked at like every other file.
CREATE POLICY system_brings ON archive_file FOR INSERT TO rodnapamet_system
  WITH CHECK (state = 'arrived' AND brought_at IS NOT NULL);
