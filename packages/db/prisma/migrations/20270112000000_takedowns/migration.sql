-- One of us takes an item down, and somebody else of us removes it. ADR 0059.

-- What the contributor is told in a letter or a text message.
ALTER TYPE "account_notice_kind" ADD VALUE 'item_taken_down';
ALTER TYPE "account_notice_kind" ADD VALUE 'item_removed';

-- Why an item is not in the archive. It ends when one of us decides about the item, or takes it down for other reasons.
CREATE TABLE "item_takedown" (
  "id" UUID NOT NULL,
  "item_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "ground" "suspension_ground" NOT NULL,
  "cause" "suspension_cause" NOT NULL,
  "explanation" TEXT NOT NULL,
  "taken_down_at" TIMESTAMPTZ(3) NOT NULL,
  "taken_down_by" UUID NOT NULL,
  "ended_at" TIMESTAMPTZ(3),
  "removed_by" UUID,

  CONSTRAINT "item_takedown_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "item_takedown_is_not_by_the_contributor" CHECK ("taken_down_by" <> "member_id"),
  CONSTRAINT "item_takedown_is_explained" CHECK (char_length("explanation") BETWEEN 20 AND 2000),
  CONSTRAINT "item_takedown_ends_after_it_began" CHECK ("ended_at" >= "taken_down_at"),
  CONSTRAINT "item_takedown_ends_with_the_removal" CHECK ("removed_by" IS NULL OR "ended_at" IS NOT NULL),
  CONSTRAINT "item_takedown_needs_two_to_remove" CHECK ("removed_by" NOT IN ("taken_down_by", "member_id"))
);
ALTER TABLE "item_takedown" ADD CONSTRAINT "item_takedown_item_id_member_id_fkey"
  FOREIGN KEY ("item_id", "member_id") REFERENCES "archive_item"("id", "member_id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "item_takedown_item_id_taken_down_at_idx" ON "item_takedown"("item_id", "taken_down_at");
CREATE INDEX "item_takedown_member_id_idx" ON "item_takedown"("member_id");
CREATE INDEX "item_takedown_ended_at_idx" ON "item_takedown"("ended_at");
-- The reasons that count are always one person's.
CREATE UNIQUE INDEX "item_takedown_is_one_at_a_time" ON "item_takedown"("item_id") WHERE "ended_at" IS NULL;

-- What we have hidden and not yet decided about, whatever has waited longest first.
CREATE INDEX "archive_item_is_hidden" ON "archive_item"("changed_at", "id") WHERE "state" = 'hidden';

ALTER TABLE item_takedown ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- The reasons stay as they were written. The contributor reads them, but not who of us wrote them or removed the item.
GRANT SELECT, INSERT, DELETE, UPDATE (ended_at, removed_by) ON item_takedown TO rodnapamet_system;
CREATE POLICY system_keeps ON item_takedown FOR ALL TO rodnapamet_system USING (true);
GRANT SELECT (id, item_id, member_id, ground, cause, explanation, taken_down_at, ended_at) ON item_takedown
  TO rodnapamet_app;
CREATE POLICY member_sees ON item_takedown FOR SELECT TO rodnapamet_app USING (member_id = viewer_id());

-- What one of us takes down while it waits for a review has not been published.
ALTER TABLE "archive_item" DROP CONSTRAINT "archive_item_was_published_once",
  ADD CONSTRAINT "archive_item_was_published_once" CHECK (
    "state" <> 'published' OR "published_at" IS NOT NULL
  );

-- New: an item that waits for its review can be hidden, and a hidden one can go back to its contributor.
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
      OR (NOT is_member AND NEW.state IN ('published', 'hidden'))
    WHEN 'published' THEN NEW.state = 'removed'
      OR (is_member AND NEW.state = 'draft') OR (NOT is_member AND NEW.state = 'hidden')
    WHEN 'hidden' THEN NEW.state = 'removed'
      -- Marked, so that one of us looks at it again when it comes back.
      OR (NOT is_member AND (NEW.state = 'published' OR (NEW.state = 'draft' AND NEW.watched)))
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

-- What one of us does to an item names the item.
ALTER TABLE "audit_log" ADD CONSTRAINT "an_item_that_goes_is_named" CHECK (
  "action" NOT IN ('item_taken_down', 'item_removed')
    OR ("member_id" IS NOT NULL AND "subject_type" = 'item' AND "subject_id" IS NOT NULL)
);
