-- The ordinary SHA-256 of a file as it was sent. ADR 0040.
ALTER TABLE "archive_file" ADD COLUMN "checksum" BYTEA;
ALTER TABLE "archive_file" ADD CONSTRAINT "archive_file_checksum_is_whole"
  CHECK (octet_length("checksum") = 32 AND ("checksum" IS NULL OR "state" = 'ready'));
GRANT UPDATE (checksum) ON archive_file TO rodnapamet_system;

-- Which copies there are of a file, for whoever may see it: everybody if its item is published, and always the
-- member who has sent it. Nothing else of the row leaves this function, above all not whose it is.
CREATE FUNCTION file_to_show(asked uuid)
RETURNS TABLE (width integer, height integer, seconds integer, is_own boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT file.width, file.height, file.seconds, own.is_own
  FROM public.archive_file AS file
  JOIN public.archive_item AS item ON item.id = file.item_id
  CROSS JOIN LATERAL (SELECT file.member_id IS NOT DISTINCT FROM public.viewer_id() AS is_own) AS own
  WHERE file.id = asked AND file.state = 'ready' AND (item.state = 'published' OR own.is_own)
$$;
GRANT EXECUTE ON FUNCTION file_to_show(uuid) TO rodnapamet_app;
