-- Whoever reviews an item can cover a place in a picture or mute a moment of a recording, if its contributor does not.
-- Both read when it was done and why, for as long as the item is there.
ALTER TABLE "archive_item"
  ADD COLUMN "covered_at" TIMESTAMPTZ(3),
  ADD COLUMN "covered_for" "return_reason"[];
ALTER TABLE "archive_item" ADD CONSTRAINT "archive_item_is_covered_for_a_reason" CHECK (
  ("covered_at" IS NULL) = ("covered_for" IS NULL)
    AND "covered_for" <> '{}'
    AND "covered_for" <@ '{living_person, consent_doubtful, personal_number}'
);
GRANT SELECT (covered_at, covered_for) ON archive_item TO rodnapamet_app;
GRANT UPDATE (covered_at, covered_for) ON archive_item TO rodnapamet_system;
GRANT UPDATE (hidden, muted) ON archive_file TO rodnapamet_system;

-- New: a removed item does not say either that we have covered something in it.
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
    NEW.covered_at := NULL;
    NEW.covered_for := NULL;
  END IF;
  RETURN NEW;
END;
$$;

-- What one of us does to an item names the item.
ALTER TABLE "audit_log" ADD CONSTRAINT "a_covered_item_is_named" CHECK (
  "action" <> 'item_covered'
    OR ("member_id" IS NOT NULL AND "subject_type" = 'item' AND "subject_id" IS NOT NULL)
);
