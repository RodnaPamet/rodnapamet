-- Somebody without an account gives their photographs to a member who brings them. They agree once to all of them.
ALTER TYPE "consent_purpose" ADD VALUE 'lent';

-- The consent of whoever has given the item. It stays here when the proof goes, five years after its end: then nobody
-- stands behind the item any more, and it does not become the contributor's own.
ALTER TABLE "archive_item" ADD COLUMN "giver" UUID;
CREATE INDEX "archive_item_giver_idx" ON "archive_item"("giver");

GRANT SELECT (giver), UPDATE (giver) ON archive_item TO rodnapamet_app;

-- A member can only name a consent that they have heard or seen themselves. Runs after archive_item_moves, which also
-- looks whether what we have checked is changed behind our back.
CREATE FUNCTION check_giver() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF NEW.state = 'removed' THEN
    NEW.giver := NULL;
  ELSIF NEW.giver IS NOT NULL AND NEW.giver IS DISTINCT FROM OLD.giver AND NOT EXISTS (
    SELECT FROM public.consent
    WHERE id = NEW.giver AND purpose = 'lent' AND taken_by = NEW.member_id
  ) THEN
    RAISE EXCEPTION 'Nobody has given this to the member' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER archive_item_of_giver BEFORE UPDATE ON archive_item
  FOR EACH ROW EXECUTE FUNCTION check_giver();
