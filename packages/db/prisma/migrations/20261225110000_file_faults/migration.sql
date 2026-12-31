-- Why a file was refused. ADR 0038.
CREATE TYPE "file_fault" AS ENUM (
  'incomplete', 'wrong_type', 'film', 'harmful', 'broken', 'locked', 'too_large'
);
ALTER TABLE "archive_file" ADD COLUMN "fault" "file_fault";

-- Until now a file was refused only if it was not the one that had been announced. The owner of the table is
-- held by its policies as well, so it needs one for a moment.
CREATE POLICY owner_names_the_fault ON archive_file FOR UPDATE TO rodnapamet_owner
  USING (state = 'refused') WITH CHECK (state = 'refused');
UPDATE archive_file SET fault = 'incomplete' WHERE state = 'refused';
DROP POLICY owner_names_the_fault ON archive_file;
ALTER TABLE "archive_file" ADD CONSTRAINT "archive_file_is_refused_for_a_reason"
  CHECK (("fault" IS NULL) = ("state" <> 'refused'));

-- We look for ourselves what kind of file it is, and write that down instead of what the browser said.
GRANT UPDATE (type, fault) ON archive_file TO rodnapamet_system;

-- To find the same file once more.
CREATE INDEX "archive_file_fingerprint_idx" ON "archive_file"("fingerprint");

-- In which published item a file is already. A member sees only their own files, and may learn nothing about
-- what others have sent and nobody has published yet.
CREATE FUNCTION published_item_with(asked_fingerprint bytea) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT item.id FROM public.archive_file AS file JOIN public.archive_item AS item ON item.id = file.item_id
  WHERE file.fingerprint = asked_fingerprint AND file.state = 'ready' AND item.state = 'published'
  ORDER BY item.published_at, item.id LIMIT 1
$$;
GRANT EXECUTE ON FUNCTION published_item_with(bytea) TO rodnapamet_app, rodnapamet_system;
