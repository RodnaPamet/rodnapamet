-- What we measure of a file while we make the copies that the pages show. ADR 0039.
ALTER TABLE "archive_file"
  ADD COLUMN "width" INTEGER,
  ADD COLUMN "height" INTEGER,
  ADD COLUMN "seconds" INTEGER,
  ADD COLUMN "wave" BYTEA;
ALTER TABLE "archive_file" ADD CONSTRAINT "archive_file_measures_fit" CHECK (
  ("width" IS NULL) = ("height" IS NULL)
  AND ("seconds" IS NULL) = ("wave" IS NULL)
  AND ("width" IS NULL OR "seconds" IS NULL)
  AND "width" > 0 AND "height" > 0 AND "seconds" >= 0 AND octet_length("wave") BETWEEN 1 AND 1000
);
ALTER TABLE "archive_file" ADD CONSTRAINT "archive_file_is_measured_when_ready"
  CHECK ("state" = 'ready' OR ("width" IS NULL AND "seconds" IS NULL));
GRANT UPDATE (width, height, seconds, wave) ON archive_file TO rodnapamet_system;

-- The copies lie in the storage, which knows nothing of our rows. Whoever deletes a row, also with a whole
-- item or a whole profile, need not think of them: the worker hears of it and takes them away.
CREATE POLICY owner_tells_of_gone_files ON outbox FOR INSERT TO rodnapamet_owner
  WITH CHECK (name = 'archive_file.gone' AND member_id IS NULL);
CREATE FUNCTION tell_of_gone_file() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  INSERT INTO public.outbox (id, aggregate_type, aggregate_id, name, data, member_id)
  VALUES (gen_random_uuid(), 'archive_file', OLD.id, 'archive_file.gone', '{}', NULL);
  RETURN NULL;
END
$$;
-- Nobody makes copies of a file that never arrived.
CREATE TRIGGER archive_file_is_gone AFTER DELETE ON archive_file
  FOR EACH ROW WHEN (OLD.state <> 'awaited') EXECUTE FUNCTION tell_of_gone_file();
