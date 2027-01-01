-- A program can write down what is said in a recording, if its contributor asks for it. It listens to ten minutes at a
-- time, writes them into "transcript" and says here how far it has got. Once it has ended, or was told to, this is as
-- long as the recording. Nothing: a person has written it. ADR 0057.
ALTER TABLE "archive_file" ADD COLUMN "heard_until" INTEGER;
ALTER TABLE "archive_file" ADD CONSTRAINT "archive_file_is_heard_to_its_end"
  CHECK ("heard_until" IS NULL
    OR ("state" = 'ready' AND "seconds" IS NOT NULL AND "heard_until" BETWEEN 0 AND "seconds"));
GRANT UPDATE (heard_until) ON archive_file TO rodnapamet_app;
GRANT UPDATE (transcript, heard_until) ON archive_file TO rodnapamet_system;

-- As before. Now this changes too of a file that we have looked at.
CREATE OR REPLACE TRIGGER archive_file_moves_forward BEFORE UPDATE ON archive_file
  FOR EACH ROW WHEN (row_security_active('archive_file') AND CASE OLD.state
    WHEN 'awaited' THEN NEW.state NOT IN ('awaited', 'arrived')
    WHEN 'arrived' THEN NEW.state = 'awaited'
    ELSE to_jsonb(OLD) - '{hidden,veiled,muted,silenced,transcript,heard_until,reading}'::text[]
      <> to_jsonb(NEW) - '{hidden,veiled,muted,silenced,transcript,heard_until,reading}'::text[]
  END) EXECUTE FUNCTION refuse_file_change();

-- As before. "reading" now says also of a recording whether a program has written down its words.
CREATE OR REPLACE FUNCTION files_to_read(asked uuid)
RETURNS TABLE (
  file uuid, part integer, first integer, pages integer, width integer, height integer, seconds integer,
  reading reading_state
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT file.id, (row_number() OVER in_order)::integer,
    (1 + coalesce(sum(size.pages) OVER (in_order ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0))::integer,
    size.pages, file.width, file.height, file.seconds,
    CASE WHEN file.heard_until IS NULL THEN file.reading ELSE 'done' END
  FROM public.archive_file AS file
  JOIN public.archive_item AS item ON item.id = file.item_id
  CROSS JOIN LATERAL (
    SELECT CASE WHEN file.seconds IS NULL THEN coalesce(file.pages, 1)
      ELSE greatest(1, ceil(file.seconds / 600.0)) END::integer AS pages
  ) AS size
  WHERE item.id = asked AND item.state = 'published' AND file.state = 'ready'
  WINDOW in_order AS (ORDER BY file.position, file.id)
$$;
