-- What is said in a recording. Its contributor writes it down for each file while the item is a draft, and it stays
-- here as they wrote it. What everybody reads are its pages of ten minutes in "archive_text", as those of a book are,
-- without what nobody shall hear: see withoutMuted() in packages/domain. ADR 0055.
ALTER TABLE "archive_file" ADD COLUMN "transcript" TEXT;
-- Until we have listened to a file we do not know that it is a recording, nor how long it is.
ALTER TABLE "archive_file" ADD CONSTRAINT "archive_file_says_what_is_heard"
  CHECK ("transcript" IS NULL
    OR ("state" = 'ready' AND "seconds" IS NOT NULL AND char_length("transcript") BETWEEN 1 AND 700000));
GRANT UPDATE (transcript) ON archive_file TO rodnapamet_app;

-- As before. Now this changes too of a file that we have looked at.
CREATE OR REPLACE TRIGGER archive_file_moves_forward BEFORE UPDATE ON archive_file
  FOR EACH ROW WHEN (row_security_active('archive_file') AND CASE OLD.state
    WHEN 'awaited' THEN NEW.state NOT IN ('awaited', 'arrived')
    WHEN 'arrived' THEN NEW.state = 'awaited'
    ELSE to_jsonb(OLD) - '{hidden,veiled,muted,silenced,transcript,reading}'::text[]
      <> to_jsonb(NEW) - '{hidden,veiled,muted,silenced,transcript,reading}'::text[]
  END) EXECUTE FUNCTION refuse_file_change();

-- No program reads a recording. Its pages are written when its item is sent.
CREATE POLICY system_writes_down ON archive_text FOR INSERT TO rodnapamet_system
  WITH CHECK (EXISTS (SELECT FROM archive_file WHERE id = file_id AND state = 'ready' AND seconds IS NOT NULL));

-- Every file of a published item that has a text, or can have one: a picture, a book, or a recording with a page for
-- each ten minutes. "part": which one it is. "first": the number that its first page has in the whole item.
CREATE FUNCTION files_to_read(asked uuid)
RETURNS TABLE (
  file uuid, part integer, first integer, pages integer, width integer, height integer, seconds integer,
  reading reading_state
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT file.id, (row_number() OVER in_order)::integer,
    (1 + coalesce(sum(size.pages) OVER (in_order ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0))::integer,
    size.pages, file.width, file.height, file.seconds, file.reading
  FROM public.archive_file AS file
  JOIN public.archive_item AS item ON item.id = file.item_id
  CROSS JOIN LATERAL (
    SELECT CASE WHEN file.seconds IS NULL THEN coalesce(file.pages, 1)
      ELSE greatest(1, ceil(file.seconds / 600.0)) END::integer AS pages
  ) AS size
  WHERE item.id = asked AND item.state = 'published' AND file.state = 'ready'
  WINDOW in_order AS (ORDER BY file.position, file.id)
$$;
GRANT EXECUTE ON FUNCTION files_to_read(uuid) TO rodnapamet_app, rodnapamet_system;

-- As before, and now also in what is said.
CREATE OR REPLACE FUNCTION pages_with_words(asked uuid, wanted jsonb)
RETURNS TABLE (number integer, file uuid, page integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT shown.first + text.page - 1, text.file_id, text.page::integer
  FROM public.files_to_read(asked) AS shown
  JOIN public.archive_text AS text ON text.file_id = shown.file
  LEFT JOIN LATERAL (
    SELECT version.words FROM public.text_version AS version
    WHERE version.file_id = text.file_id AND version.page = text.page
    ORDER BY version.number DESC LIMIT 1
  ) AS latest ON true
  WHERE NOT EXISTS (
    SELECT FROM jsonb_array_elements(wanted) AS word(ways)
    WHERE NOT EXISTS (
      SELECT FROM jsonb_array_elements_text(word.ways) AS way(form)
      WHERE strpos(coalesce(latest.words, text.words), way.form) > 0
    )
  )
$$;

-- Whether anything is written on one of its pages.
CREATE FUNCTION is_written_down(asked uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT EXISTS (
    SELECT FROM public.files_to_read(asked) AS shown
    JOIN public.archive_text AS text ON text.file_id = shown.file
    WHERE public.text_to_show(text.file_id, text.page) <> ''
  )
$$;
GRANT EXECUTE ON FUNCTION is_written_down(uuid) TO rodnapamet_app;
