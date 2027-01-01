-- Moments of a recording that nobody but its contributor shall hear. Two numbers for each of them, in seconds, as
-- numbersOfMoments() writes them. What the contributor wants is "muted", what our copy is silent about already is
-- "silenced". They are as "hidden" and "veiled" are for a picture, but a second can be a larger number. ADR 0053.
ALTER TABLE "archive_file"
  ADD COLUMN "muted" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  ADD COLUMN "silenced" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];
ALTER TABLE "archive_file" ADD CONSTRAINT "archive_file_mutes_moments"
  CHECK (cardinality("muted") <= 200 AND cardinality("muted") % 2 = 0
    AND array_position("muted", NULL) IS NULL AND 0 <= ALL ("muted") AND "seconds" + 1 >= ALL ("muted"));
-- We make no copies of anything else.
ALTER TABLE "archive_file" ADD CONSTRAINT "archive_file_mutes_in_recordings"
  CHECK ("muted" = '{}' OR ("state" = 'ready' AND "seconds" IS NOT NULL));
GRANT UPDATE (muted) ON archive_file TO rodnapamet_app;
GRANT UPDATE (silenced) ON archive_file TO rodnapamet_system;

-- As before. Now these change too of a file that we have looked at.
CREATE OR REPLACE TRIGGER archive_file_moves_forward BEFORE UPDATE ON archive_file
  FOR EACH ROW WHEN (row_security_active('archive_file') AND CASE OLD.state
    WHEN 'awaited' THEN NEW.state NOT IN ('awaited', 'arrived')
    WHEN 'arrived' THEN NEW.state = 'awaited'
    ELSE to_jsonb(OLD) - '{hidden,veiled,muted,silenced,reading}'::text[]
      <> to_jsonb(NEW) - '{hidden,veiled,muted,silenced,reading}'::text[]
  END) EXECUTE FUNCTION refuse_file_change();

-- As before, and everybody has to be given the copy of a recording that is silent where it shall be.
DROP FUNCTION file_to_show(uuid, integer);
CREATE FUNCTION file_to_show(asked uuid, page integer DEFAULT 1)
RETURNS TABLE (
  width integer, height integer, seconds integer, is_own boolean, hidden smallint[], muted integer[], pages smallint
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT coalesce(leaf.width, file.width), coalesce(leaf.height, file.height), file.seconds, own.is_own,
    CASE WHEN own.before_others THEN '{}' ELSE file.hidden END,
    CASE WHEN own.before_others THEN '{}' ELSE file.muted END,
    file.pages
  FROM public.archive_file AS file
  JOIN public.archive_item AS item ON item.id = file.item_id
  CROSS JOIN LATERAL (
    SELECT file.member_id IS NOT DISTINCT FROM public.viewer_id() AS is_own,
      item.state IN ('draft', 'uploaded', 'processing') AS before_others
  ) AS own
  LEFT JOIN public.archive_page AS leaf ON leaf.file_id = file.id AND leaf.number = page
  WHERE file.id = asked AND file.state = 'ready' AND (item.state = 'published' OR own.is_own)
    AND (leaf.number IS NOT NULL OR (page = 1 AND file.pages IS NULL))
$$;
GRANT EXECUTE ON FUNCTION file_to_show(uuid, integer) TO rodnapamet_app;
