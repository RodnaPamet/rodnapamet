-- The pages of a PDF, each drawn as a picture that the site can show. ADR 0045. A picture is one page by itself and
-- has no row here. They are written one after another while the file is looked at, so that whoever has to begin
-- again goes on where the last attempt stopped.
CREATE TABLE "archive_page" (
  "file_id" UUID NOT NULL,
  "number" SMALLINT NOT NULL,
  "width" INTEGER NOT NULL,
  "height" INTEGER NOT NULL,
  CONSTRAINT "archive_page_pkey" PRIMARY KEY ("file_id", "number"),
  CONSTRAINT "archive_page_has_a_place" CHECK ("number" BETWEEN 1 AND 2000),
  CONSTRAINT "archive_page_measures_fit" CHECK ("width" > 0 AND "height" > 0)
);
ALTER TABLE "archive_page" ADD CONSTRAINT "archive_page_file_id_fkey"
  FOREIGN KEY ("file_id") REFERENCES "archive_file"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE archive_page ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- The site learns of a page only from file_to_show(), which asks who may see the file. Pages go with their file.
GRANT SELECT, INSERT ON archive_page TO rodnapamet_system;
CREATE POLICY system_sees ON archive_page FOR SELECT TO rodnapamet_system USING (true);
CREATE POLICY system_draws ON archive_page FOR INSERT TO rodnapamet_system
  WITH CHECK (EXISTS (SELECT FROM archive_file WHERE id = file_id AND state = 'arrived'));
CREATE POLICY owner_reads ON archive_page FOR SELECT TO rodnapamet_owner USING (true);

-- How many pages a PDF has. Its width and height are those of the first one, which stands for the whole. Nothing is
-- hidden in a page: a document of which others may not see everything is not for the archive.
ALTER TABLE "archive_file" ADD COLUMN "pages" SMALLINT;
ALTER TABLE "archive_file" ADD CONSTRAINT "archive_file_counts_pages"
  CHECK ("pages" IS NULL OR ("pages" BETWEEN 1 AND 2000 AND "width" IS NOT NULL AND "hidden" = '{}'));
GRANT UPDATE (pages) ON archive_file TO rodnapamet_system;

-- As before, and now for one page of a book as well. Without a number it is the first.
DROP FUNCTION file_to_show(uuid);
CREATE FUNCTION file_to_show(asked uuid, page integer DEFAULT 1)
RETURNS TABLE (
  width integer, height integer, seconds integer, is_own boolean, hidden smallint[], pages smallint
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT coalesce(leaf.width, file.width), coalesce(leaf.height, file.height), file.seconds, own.is_own,
    CASE WHEN item.state IN ('draft', 'uploaded', 'processing') THEN '{}' ELSE file.hidden END,
    file.pages
  FROM public.archive_file AS file
  JOIN public.archive_item AS item ON item.id = file.item_id
  CROSS JOIN LATERAL (SELECT file.member_id IS NOT DISTINCT FROM public.viewer_id() AS is_own) AS own
  LEFT JOIN public.archive_page AS leaf ON leaf.file_id = file.id AND leaf.number = page
  WHERE file.id = asked AND file.state = 'ready' AND (item.state = 'published' OR own.is_own)
    AND (leaf.number IS NOT NULL OR (page = 1 AND file.pages IS NULL))
$$;
GRANT EXECUTE ON FUNCTION file_to_show(uuid, integer) TO rodnapamet_app;
