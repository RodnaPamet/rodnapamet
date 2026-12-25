-- Step 5.1: what members put into the archive, where it is from, and who is mentioned in it. ADR 0035.

CREATE TYPE "item_kind" AS ENUM ('photo', 'album', 'document', 'book', 'audio', 'map');
CREATE TYPE "item_state" AS ENUM
  ('draft', 'uploaded', 'processing', 'in_review', 'published', 'hidden', 'removed');
CREATE TYPE "calendar" AS ENUM ('gregorian', 'julian', 'unknown');
CREATE TYPE "original_holder" AS ENUM ('contributor', 'relative', 'institution', 'unknown');
CREATE TYPE "item_rights" AS ENUM ('own_work', 'expired', 'author_unknown', 'permission');
CREATE TYPE "mention_role" AS ENUM ('shown', 'named', 'speaks', 'made');
CREATE TYPE "declared_status" AS ENUM ('living', 'deceased', 'unknown');

CREATE TABLE "archive_item" (
  "id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "kind" "item_kind" NOT NULL,
  "state" "item_state" NOT NULL DEFAULT 'draft',
  "watched" BOOLEAN NOT NULL DEFAULT false,
  "title" TEXT,
  "description" TEXT,
  "dated" TEXT,
  "date_edtf" TEXT,
  "earliest" DATE,
  "latest" DATE,
  "calendar" "calendar",
  "calendar_by" UUID,
  "holder" "original_holder",
  "institution" TEXT,
  "source" TEXT,
  "rights" "item_rights",
  "rights_note" TEXT,
  "language" TEXT,
  "shows_living" BOOLEAN,
  "begun_at" TIMESTAMPTZ(3) NOT NULL,
  "changed_at" TIMESTAMPTZ(3) NOT NULL,
  "sent_at" TIMESTAMPTZ(3),
  "published_at" TIMESTAMPTZ(3),

  CONSTRAINT "archive_item_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "archive_item_texts_fit" CHECK (
    length("title") BETWEEN 3 AND 200
      AND length("description") BETWEEN 1 AND 5000
      AND length("dated") BETWEEN 1 AND 100
      AND length("date_edtf") BETWEEN 1 AND 40
      AND length("institution") BETWEEN 1 AND 200
      AND length("source") BETWEEN 1 AND 300
      AND length("rights_note") BETWEEN 1 AND 300
  ),
  CONSTRAINT "archive_item_language_is_a_code" CHECK ("language" ~ '^[a-z]{2,3}$'),
  CONSTRAINT "archive_item_can_be_sorted_by_its_date" CHECK (
    ("date_edtf" IS NULL) = (num_nonnulls("earliest", "latest") = 0)
  ),
  CONSTRAINT "archive_item_dates_are_in_order" CHECK ("earliest" <= "latest"),
  CONSTRAINT "archive_item_calendar_is_decided_by_somebody" CHECK (
    ("calendar" IS NULL) = ("calendar_by" IS NULL)
      AND ("calendar" IS NULL OR "date_edtf" IS NOT NULL)
  ),
  -- What wrongOfItem() in packages/domain asks for before an item is sent.
  CONSTRAINT "archive_item_is_whole_when_sent" CHECK (
    "state" IN ('draft', 'removed') OR (
      num_nulls("title", "holder", "rights", "shows_living", "sent_at") = 0
        AND ("dated" IS NOT NULL OR "date_edtf" IS NULL)
        AND ("holder" = 'institution') = ("institution" IS NOT NULL)
        AND ("rights_note" IS NOT NULL OR "rights" NOT IN ('expired', 'permission'))
        AND ("language" IS NOT NULL OR "kind" <> 'audio')
    )
  ),
  CONSTRAINT "archive_item_was_published_once" CHECK (
    "state" NOT IN ('published', 'hidden') OR "published_at" IS NOT NULL
  ),
  CONSTRAINT "archive_item_removed_is_empty" CHECK (
    "state" <> 'removed' OR num_nonnulls("title", "description", "dated", "date_edtf", "holder",
      "institution", "source", "rights", "rights_note", "language", "shows_living") = 0
  )
);

-- For the tables below, whose rows name the contributor as well. So their policies ask for no other table.
CREATE UNIQUE INDEX "archive_item_id_member_id_key" ON "archive_item"("id", "member_id");
CREATE INDEX "archive_item_member_id_changed_at_idx" ON "archive_item"("member_id", "changed_at");
CREATE INDEX "archive_item_on_its_way" ON "archive_item"("state", "sent_at", "id")
  WHERE "state" IN ('uploaded', 'processing', 'in_review');

CREATE TABLE "archive_item_settlement" (
  "item_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "settlement" TEXT NOT NULL,

  CONSTRAINT "archive_item_settlement_pkey" PRIMARY KEY ("item_id", "settlement")
);

CREATE INDEX "archive_item_settlement_member_id_idx" ON "archive_item_settlement"("member_id");
CREATE INDEX "archive_item_settlement_settlement_idx" ON "archive_item_settlement"("settlement");

CREATE TABLE "person_mention" (
  "id" UUID NOT NULL,
  "item_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "role" "mention_role" NOT NULL,
  "name" TEXT NOT NULL,
  "declared" "declared_status" NOT NULL,
  "declared_by" UUID NOT NULL,
  "confirmed_by" UUID,
  "born_in" SMALLINT,
  "died_in" SMALLINT,
  "x" SMALLINT,
  "y" SMALLINT,
  "second" INTEGER,
  "person" UUID,

  CONSTRAINT "person_mention_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "person_mention_name_fits" CHECK (length("name") BETWEEN 1 AND 150),
  CONSTRAINT "person_mention_years_are_in_order" CHECK ("born_in" > 0 AND "died_in" > 0
    AND "born_in" <= "died_in"),
  CONSTRAINT "person_mention_has_died" CHECK (
    "declared" = 'deceased' OR num_nonnulls("died_in", "confirmed_by") = 0
  ),
  -- Nobody is the second one to say what they have said themselves.
  CONSTRAINT "person_mention_is_confirmed_by_another" CHECK ("confirmed_by" <> "declared_by"),
  CONSTRAINT "person_mention_is_at_one_place" CHECK (
    ("x" IS NULL) = ("y" IS NULL) AND num_nonnulls("x", "second") < 2
      AND "x" BETWEEN 0 AND 1000 AND "y" BETWEEN 0 AND 1000 AND "second" >= 0
  )
);

CREATE INDEX "person_mention_item_id_idx" ON "person_mention"("item_id");
CREATE INDEX "person_mention_member_id_idx" ON "person_mention"("member_id");

ALTER TABLE "archive_item" ADD CONSTRAINT "archive_item_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "archive_item_settlement" ADD CONSTRAINT "archive_item_settlement_item_id_member_id_fkey"
  FOREIGN KEY ("item_id", "member_id") REFERENCES "archive_item"("id", "member_id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "archive_item_settlement" ADD CONSTRAINT "archive_item_settlement_settlement_fkey"
  FOREIGN KEY ("settlement") REFERENCES "settlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "person_mention" ADD CONSTRAINT "person_mention_item_id_member_id_fkey"
  FOREIGN KEY ("item_id", "member_id") REFERENCES "archive_item"("id", "member_id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- The changes of state that canMove() in packages/domain allows. A test compares the two. Whoever comes for
-- a member can do what the contributor can, and our programs and our team can do the rest.
CREATE FUNCTION move_archive_item() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  is_member CONSTANT BOOLEAN := NOT pg_has_role(current_user, 'rodnapamet_system', 'USAGE');
  not_content CONSTANT TEXT[] := ARRAY['state', 'changed_at', 'sent_at'];
  is_allowed CONSTANT BOOLEAN := CASE OLD.state
    WHEN 'draft' THEN NEW.state = 'removed' OR (is_member AND NEW.state = 'uploaded')
    WHEN 'uploaded' THEN NEW.state = 'removed'
      OR (is_member AND NEW.state = 'draft') OR (NOT is_member AND NEW.state = 'processing')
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
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER archive_item_moves BEFORE UPDATE ON archive_item
  FOR EACH ROW EXECUTE FUNCTION move_archive_item();

ALTER TABLE archive_item ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE archive_item_settlement ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE person_mention ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- For now members see their own items only. What everybody sees comes with the pages of the archive (5.8).
GRANT SELECT (id, member_id, kind, state, title, description, dated, date_edtf, earliest, latest,
    calendar, calendar_by, holder, institution, source, rights, rights_note, language, shows_living,
    begun_at, changed_at, sent_at, published_at),
  INSERT (id, member_id, kind, state, begun_at, changed_at),
  UPDATE (kind, state, title, description, dated, date_edtf, earliest, latest, calendar, holder,
    institution, source, rights, rights_note, language, shows_living, changed_at, sent_at)
  ON archive_item TO rodnapamet_app;
CREATE POLICY member_sees ON archive_item FOR SELECT TO rodnapamet_app
  USING (member_id = viewer_id());
CREATE POLICY member_begins ON archive_item FOR INSERT TO rodnapamet_app
  WITH CHECK (member_id = viewer_id() AND state = 'draft');
CREATE POLICY member_changes ON archive_item FOR UPDATE TO rodnapamet_app
  USING (member_id = viewer_id());
GRANT SELECT, UPDATE (state, watched, earliest, latest, calendar, calendar_by, changed_at, published_at)
  ON archive_item TO rodnapamet_system;
CREATE POLICY system_keeps ON archive_item FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY owner_reads ON archive_item FOR SELECT TO rodnapamet_owner USING (true);

GRANT SELECT, INSERT, DELETE ON archive_item_settlement TO rodnapamet_app;
CREATE POLICY member_sees ON archive_item_settlement FOR SELECT TO rodnapamet_app
  USING (member_id = viewer_id());
CREATE POLICY member_adds ON archive_item_settlement FOR INSERT TO rodnapamet_app
  WITH CHECK (member_id = viewer_id() AND EXISTS (
    SELECT FROM archive_item WHERE id = item_id AND state = 'draft'
  ));
CREATE POLICY member_takes_out ON archive_item_settlement FOR DELETE TO rodnapamet_app
  USING (member_id = viewer_id() AND EXISTS (
    SELECT FROM archive_item WHERE id = item_id AND state IN ('draft', 'removed')
  ));
GRANT SELECT, DELETE ON archive_item_settlement TO rodnapamet_system;
CREATE POLICY system_keeps ON archive_item_settlement FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY owner_reads ON archive_item_settlement FOR SELECT TO rodnapamet_owner USING (true);

-- A mention whose facts change is written anew, so that nobody has confirmed what they have not read. That
-- is why members can change only where somebody stands.
GRANT SELECT (id, item_id, member_id, role, name, declared, declared_by, confirmed_by, born_in, died_in,
    x, y, second),
  INSERT (id, item_id, member_id, role, name, declared, declared_by, born_in, died_in, x, y, second),
  UPDATE (role, x, y, second), DELETE
  ON person_mention TO rodnapamet_app;
CREATE POLICY member_sees ON person_mention FOR SELECT TO rodnapamet_app
  USING (member_id = viewer_id());
CREATE POLICY member_adds ON person_mention FOR INSERT TO rodnapamet_app
  WITH CHECK (member_id = viewer_id() AND declared_by = viewer_id() AND EXISTS (
    SELECT FROM archive_item WHERE id = item_id AND state = 'draft'
  ));
CREATE POLICY member_moves ON person_mention FOR UPDATE TO rodnapamet_app
  USING (member_id = viewer_id() AND EXISTS (
    SELECT FROM archive_item WHERE id = item_id AND state = 'draft'
  ));
CREATE POLICY member_takes_out ON person_mention FOR DELETE TO rodnapamet_app
  USING (member_id = viewer_id() AND EXISTS (
    SELECT FROM archive_item WHERE id = item_id AND state IN ('draft', 'removed')
  ));
GRANT SELECT, UPDATE (confirmed_by), DELETE ON person_mention TO rodnapamet_system;
CREATE POLICY system_keeps ON person_mention FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY owner_reads ON person_mention FOR SELECT TO rodnapamet_owner USING (true);
