-- Round places in a picture that nobody but its contributor shall see. Three thousandths for each of them, as
-- numbersOf() writes them. What the contributor wants is "hidden", what the copies hide already is "veiled". ADR 0042.
ALTER TABLE "archive_file"
  ADD COLUMN "hidden" SMALLINT[] NOT NULL DEFAULT ARRAY[]::SMALLINT[],
  ADD COLUMN "veiled" SMALLINT[] NOT NULL DEFAULT ARRAY[]::SMALLINT[];
ALTER TABLE "archive_file" ADD CONSTRAINT "archive_file_hides_places"
  CHECK (cardinality("hidden") <= 450 AND cardinality("hidden") % 3 = 0
    AND array_position("hidden", NULL) IS NULL AND 0 <= ALL ("hidden") AND 1000 >= ALL ("hidden"));
-- We draw no copies of anything else.
ALTER TABLE "archive_file" ADD CONSTRAINT "archive_file_hides_in_pictures"
  CHECK ("hidden" = '{}' OR ("state" = 'ready' AND "width" IS NOT NULL));
GRANT UPDATE (hidden) ON archive_file TO rodnapamet_app;
GRANT UPDATE (veiled) ON archive_file TO rodnapamet_system;

-- A row has to satisfy only one of several policies before a change, and one, perhaps another, after it. So with a
-- second one for changes they no longer say how a file may move, and this does it. It is the same as canFileMove().
-- Of a file that we have looked at nothing else changes any more. It binds everybody whom the policies bind.
CREATE FUNCTION refuse_file_change() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'This does not change of a file that is %.', OLD.state
    USING ERRCODE = 'check_violation', CONSTRAINT = 'archive_file_moves_forward';
END
$$;
CREATE TRIGGER archive_file_moves_forward BEFORE UPDATE ON archive_file
  FOR EACH ROW WHEN (row_security_active('archive_file') AND CASE OLD.state
    WHEN 'awaited' THEN NEW.state NOT IN ('awaited', 'arrived')
    WHEN 'arrived' THEN NEW.state = 'awaited'
    ELSE to_jsonb(OLD) - '{hidden,veiled}'::text[] <> to_jsonb(NEW) - '{hidden,veiled}'::text[]
  END) EXECUTE FUNCTION refuse_file_change();

CREATE POLICY member_hides ON archive_file FOR UPDATE TO rodnapamet_app
  USING (member_id = viewer_id() AND state = 'ready' AND EXISTS (
    SELECT FROM archive_item WHERE id = item_id AND state = 'draft'
  ))
  WITH CHECK (member_id = viewer_id() AND state = 'ready');
CREATE POLICY system_veils ON archive_file FOR UPDATE TO rodnapamet_system
  USING (state = 'ready') WITH CHECK (state = 'ready');

-- Everybody has to be shown the copies that hide what shall be hidden, whether they are there or not. Before we have
-- drawn them only the contributor sees the picture, and as it is.
DROP FUNCTION file_to_show(uuid);
CREATE FUNCTION file_to_show(asked uuid)
RETURNS TABLE (width integer, height integer, seconds integer, is_own boolean, hidden smallint[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT file.width, file.height, file.seconds, own.is_own,
    CASE WHEN item.state IN ('draft', 'uploaded', 'processing') THEN '{}' ELSE file.hidden END
  FROM public.archive_file AS file
  JOIN public.archive_item AS item ON item.id = file.item_id
  CROSS JOIN LATERAL (SELECT file.member_id IS NOT DISTINCT FROM public.viewer_id() AS is_own) AS own
  WHERE file.id = asked AND file.state = 'ready' AND (item.state = 'published' OR own.is_own)
$$;
GRANT EXECUTE ON FUNCTION file_to_show(uuid) TO rodnapamet_app;
