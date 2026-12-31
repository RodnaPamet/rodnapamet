-- People who can be recognised in a photograph agree to it, and can take that back. Then the photograph goes back
-- to whoever has brought it, or nobody sees it any more.

-- Once the photograph itself has been deleted there is nothing left to agree to.
ALTER TYPE "withdrawal_way" ADD VALUE 'gone';

CREATE INDEX "consent_thing_id_idx" ON "consent"("thing_id");

-- Whoever has heard or seen that somebody agrees knows that they do, and has to know when they do not any more.
CREATE POLICY taker_sees ON consent FOR SELECT TO rodnapamet_app USING (taken_by = viewer_id());
CREATE POLICY taker_sees ON consent_withdrawal FOR SELECT TO rodnapamet_app
  USING (EXISTS (SELECT FROM consent WHERE id = consent_id AND taken_by = viewer_id()));

-- As before, but our programs can also give back what has only just been sent.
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
  END IF;
  RETURN NEW;
END;
$$;
