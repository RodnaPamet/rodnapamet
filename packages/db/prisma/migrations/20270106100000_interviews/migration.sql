ALTER TABLE "consent" DROP CONSTRAINT "consent_is_about_a_thing", ADD CONSTRAINT "consent_is_about_a_thing"
  CHECK (("purpose" IN ('recording', 'photo', 'named', 'remembered')) = ("thing_id" IS NOT NULL));

CREATE TYPE "interview_form" AS ENUM ('values', 'story', 'talk');
CREATE TYPE "story_kind" AS ENUM ('tale', 'legend', 'village', 'custom', 'song', 'craft', 'life', 'other');
CREATE TYPE "speaker_relation" AS ENUM ('self', 'parent', 'grandparent', 'great_grandparent', 'spouse',
  'sibling', 'kin', 'neighbour', 'friend', 'other');
CREATE TYPE "speaker_shown_as" AS ENUM ('initials', 'age');

ALTER TABLE "archive_item" ADD COLUMN "interview" "interview_form", ADD COLUMN "story" "story_kind",
  ADD CONSTRAINT "archive_item_is_an_interview" CHECK (
    ("interview" IS NULL OR "kind" = 'audio') AND ("story" IS NULL OR "interview" IS NOT DISTINCT FROM 'story')
  ),
  ADD CONSTRAINT "archive_item_removed_has_no_interview" CHECK (
    "state" <> 'removed' OR num_nonnulls("interview", "story") = 0
  );
GRANT SELECT (interview, story), UPDATE (interview, story) ON archive_item TO rodnapamet_app;

-- As before, and a removed recording also forgets what kind of interview it was.
CREATE OR REPLACE FUNCTION move_archive_item() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  is_member CONSTANT BOOLEAN := NOT pg_has_role(current_user, 'rodnapamet_system', 'USAGE');
  not_content CONSTANT TEXT[] := ARRAY['state', 'changed_at', 'sent_at'];
  is_allowed CONSTANT BOOLEAN := CASE OLD.state
    WHEN 'draft' THEN NEW.state = 'removed' OR (is_member AND NEW.state = 'uploaded')
    WHEN 'uploaded' THEN NEW.state IN ('draft', 'removed')
      OR (NOT is_member AND NEW.state = 'processing')
    WHEN 'processing' THEN NEW.state = 'removed'
      OR (NOT is_member AND NEW.state IN ('draft', 'in_review', 'published'))
    WHEN 'in_review' THEN NEW.state IN ('draft', 'removed')
      OR (NOT is_member AND NEW.state = 'published')
    WHEN 'published' THEN NEW.state = 'removed'
      OR (is_member AND NEW.state = 'draft') OR (NOT is_member AND NEW.state = 'hidden')
    WHEN 'hidden' THEN NEW.state = 'removed' OR (NOT is_member AND NEW.state = 'published')
    ELSE false
  END;
BEGIN
  IF NEW.state <> OLD.state AND NOT is_allowed THEN
    RAISE EXCEPTION 'An item does not go from % to %', OLD.state, NEW.state
      USING ERRCODE = 'restrict_violation';
  END IF;
  -- What we have looked at is not changed behind our back.
  IF is_member AND OLD.state <> 'draft'
    AND to_jsonb(OLD) - not_content <> to_jsonb(NEW) - not_content THEN
    RAISE EXCEPTION 'Only a draft can be changed' USING ERRCODE = 'restrict_violation';
  END IF;
  -- Whoever changes the date has decided how it is read. Members cannot say that somebody else has.
  IF is_member THEN
    NEW.calendar_by := CASE
      WHEN NEW.calendar IS NULL THEN NULL
      WHEN (NEW.calendar, NEW.date_edtf) IS DISTINCT FROM (OLD.calendar, OLD.date_edtf)
        THEN public.viewer_id()
      ELSE OLD.calendar_by
    END;
  END IF;
  -- The places and people of a removed item are deleted by moveItem() in packages/core.
  IF NEW.state = 'removed' THEN
    NEW.title := NULL;
    NEW.description := NULL;
    NEW.dated := NULL;
    NEW.date_edtf := NULL;
    NEW.earliest := NULL;
    NEW.latest := NULL;
    NEW.calendar := NULL;
    NEW.calendar_by := NULL;
    NEW.holder := NULL;
    NEW.institution := NULL;
    NEW.source := NULL;
    NEW.rights := NULL;
    NEW.rights_note := NULL;
    NEW.language := NULL;
    NEW.shows_living := NULL;
    NEW.interview := NULL;
    NEW.story := NULL;
  END IF;
  RETURN NEW;
END;
$$;

-- What a recording needs to know of whoever speaks in it, beside what the item says of all its people.
CREATE TABLE "speaker" (
  "id" UUID NOT NULL,
  "item_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "position" SMALLINT NOT NULL,
  "age" SMALLINT,
  "relation" "speaker_relation" NOT NULL,
  "home" TEXT,
  "shown_as" "speaker_shown_as" NOT NULL,
  "consent_id" UUID,
  "named_id" UUID,
  "heard_in" UUID,
  "heard_from" INTEGER,
  "heard_to" INTEGER,

  CONSTRAINT "speaker_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "speaker_has_an_age" CHECK ("age" BETWEEN 0 AND 130),
  CONSTRAINT "speaker_has_a_place" CHECK ("position" > 0),
  -- The file can go. Then the consent is heard nowhere any more, and the recording is not published.
  CONSTRAINT "speaker_is_heard_somewhere" CHECK (
    ("heard_from" IS NULL) = ("heard_to" IS NULL) AND "heard_from" >= 0 AND "heard_from" < "heard_to"
  ),
  CONSTRAINT "speaker_agrees_where_heard" CHECK (
    "heard_in" IS NULL OR num_nonnulls("consent_id", "heard_from") = 2
  ),
  CONSTRAINT "speaker_agrees_before_named" CHECK ("named_id" IS NULL OR "consent_id" IS NOT NULL)
);
CREATE INDEX "speaker_item_id_idx" ON "speaker"("item_id");
CREATE INDEX "speaker_member_id_idx" ON "speaker"("member_id");
CREATE INDEX "speaker_home_idx" ON "speaker"("home");
CREATE INDEX "speaker_heard_in_idx" ON "speaker"("heard_in");

CREATE TABLE "recording_chapter" (
  "file_id" UUID NOT NULL,
  "second" INTEGER NOT NULL,
  "item_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "question" SMALLINT,
  "title" TEXT,

  CONSTRAINT "recording_chapter_pkey" PRIMARY KEY ("file_id", "second"),
  CONSTRAINT "recording_chapter_has_begun" CHECK ("second" >= 0),
  CONSTRAINT "recording_chapter_is_about_something" CHECK (num_nonnulls("question", "title") > 0),
  CONSTRAINT "recording_chapter_question_exists" CHECK ("question" BETWEEN 1 AND 13),
  CONSTRAINT "recording_chapter_title_fits" CHECK (length("title") BETWEEN 1 AND 150)
);
CREATE INDEX "recording_chapter_item_id_idx" ON "recording_chapter"("item_id");
CREATE INDEX "recording_chapter_member_id_idx" ON "recording_chapter"("member_id");

ALTER TABLE "speaker" ADD CONSTRAINT "speaker_id_fkey"
  FOREIGN KEY ("id") REFERENCES "person_mention"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "speaker" ADD CONSTRAINT "speaker_item_id_member_id_fkey"
  FOREIGN KEY ("item_id", "member_id") REFERENCES "archive_item"("id", "member_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "speaker" ADD CONSTRAINT "speaker_home_fkey"
  FOREIGN KEY ("home") REFERENCES "settlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "speaker" ADD CONSTRAINT "speaker_heard_in_fkey"
  FOREIGN KEY ("heard_in") REFERENCES "archive_file"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "recording_chapter" ADD CONSTRAINT "recording_chapter_file_id_fkey"
  FOREIGN KEY ("file_id") REFERENCES "archive_file"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "recording_chapter" ADD CONSTRAINT "recording_chapter_item_id_member_id_fkey"
  FOREIGN KEY ("item_id", "member_id") REFERENCES "archive_item"("id", "member_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A speaker keeps their consent while the contributor corrects a name, so here the facts can be changed. Then nobody
-- has confirmed them any more.
GRANT UPDATE (name, declared, born_in, died_in) ON person_mention TO rodnapamet_app;
CREATE FUNCTION tell_mention_anew() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  NEW.confirmed_by := NULL;
  RETURN NEW;
END;
$$;
CREATE TRIGGER person_mention_told_anew BEFORE UPDATE ON person_mention
  FOR EACH ROW WHEN ((OLD.name, OLD.declared, OLD.born_in, OLD.died_in)
    IS DISTINCT FROM (NEW.name, NEW.declared, NEW.born_in, NEW.died_in))
  EXECUTE FUNCTION tell_mention_anew();

ALTER TABLE speaker ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE recording_chapter ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- Members say who speaks. Whether that person has agreed, only our program writes, together with the consent.
GRANT SELECT, INSERT (id, item_id, member_id, position, age, relation, home, shown_as),
  UPDATE (position, age, relation, home, shown_as), DELETE ON speaker TO rodnapamet_app;
CREATE POLICY member_sees ON speaker FOR SELECT TO rodnapamet_app USING (member_id = viewer_id());
CREATE POLICY member_adds ON speaker FOR INSERT TO rodnapamet_app
  WITH CHECK (member_id = viewer_id() AND EXISTS (
    SELECT FROM person_mention AS mention JOIN archive_item AS item ON item.id = mention.item_id
    WHERE mention.id = speaker.id AND mention.item_id = speaker.item_id AND mention.role = 'speaks'
      AND item.state = 'draft'
  ));
CREATE POLICY member_changes ON speaker FOR UPDATE TO rodnapamet_app
  USING (member_id = viewer_id() AND EXISTS (
    SELECT FROM archive_item WHERE id = item_id AND state = 'draft'
  ));
CREATE POLICY member_takes_out ON speaker FOR DELETE TO rodnapamet_app
  USING (member_id = viewer_id() AND EXISTS (
    SELECT FROM archive_item WHERE id = item_id AND state IN ('draft', 'removed')
  ));
GRANT SELECT, UPDATE (consent_id, named_id, heard_in, heard_from, heard_to), DELETE
  ON speaker TO rodnapamet_system;
CREATE POLICY system_keeps ON speaker FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY owner_reads ON speaker FOR SELECT TO rodnapamet_owner USING (true);

GRANT SELECT, INSERT, DELETE ON recording_chapter TO rodnapamet_app;
CREATE POLICY member_sees ON recording_chapter FOR SELECT TO rodnapamet_app USING (member_id = viewer_id());
CREATE POLICY member_adds ON recording_chapter FOR INSERT TO rodnapamet_app
  WITH CHECK (member_id = viewer_id() AND EXISTS (
    SELECT FROM archive_file AS file JOIN archive_item AS item ON item.id = file.item_id
    WHERE file.id = recording_chapter.file_id AND file.item_id = recording_chapter.item_id
      AND item.state = 'draft'
  ));
CREATE POLICY member_takes_out ON recording_chapter FOR DELETE TO rodnapamet_app
  USING (member_id = viewer_id() AND EXISTS (
    SELECT FROM archive_item WHERE id = item_id AND state IN ('draft', 'removed')
  ));
GRANT SELECT, DELETE ON recording_chapter TO rodnapamet_system;
CREATE POLICY system_keeps ON recording_chapter FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY owner_reads ON recording_chapter FOR SELECT TO rodnapamet_owner USING (true);

-- The last gate of every way to publish a recording. Everybody who speaks in it has agreed after its last file was
-- added, can still be heard agreeing, and has had fourteen days to change their mind. The same rules are in
-- isSpokenFor() and heardFrom() of packages/domain, which tell people what is missing before they get here.
CREATE FUNCTION check_speakers() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF NEW.kind <> 'audio' AND NOT EXISTS (
    SELECT FROM public.archive_file WHERE item_id = NEW.id AND type LIKE 'audio/%'
  ) THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT FROM public.person_mention WHERE item_id = NEW.id AND role = 'speaks') THEN
    RAISE EXCEPTION 'Nobody says who speaks in this recording' USING ERRCODE = 'restrict_violation';
  END IF;
  IF EXISTS (
    SELECT FROM public.person_mention AS mention LEFT JOIN public.speaker AS who ON who.id = mention.id
    WHERE mention.item_id = NEW.id AND mention.role = 'speaks' AND NOT EXISTS (
      SELECT FROM public.consent AS agreed
      WHERE agreed.id = who.consent_id AND agreed.thing_id = NEW.id
        AND ((agreed.purpose = 'recording' AND (agreed.way = 'tap') = (who.relation = 'self')
            AND (agreed.way <> 'spoken' OR who.heard_in IS NOT NULL))
          OR (agreed.purpose = 'remembered' AND mention.declared = 'deceased'))
        AND agreed.given_at <= NEW.changed_at - INTERVAL '336 hours'
        AND NOT EXISTS (SELECT FROM public.consent_withdrawal WHERE consent_id = agreed.id)
        AND NOT EXISTS (
          SELECT FROM public.archive_file WHERE item_id = NEW.id AND begun_at > agreed.given_at
        )
    )
  ) THEN
    RAISE EXCEPTION 'Not everybody in this recording has agreed fourteen days ago'
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER archive_item_speakers_agree BEFORE UPDATE ON archive_item
  FOR EACH ROW WHEN (NEW.state = 'published' AND OLD.state <> 'published')
  EXECUTE FUNCTION check_speakers();
