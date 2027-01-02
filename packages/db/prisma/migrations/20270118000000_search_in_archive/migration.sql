-- Searching in the whole archive. ADR 0065.

-- One row for each published item, with nothing in it that everybody cannot read on the page of the item. So this table
-- needs no rule about who may see what. It is gone in the same moment as the item.
CREATE TABLE "archive_entry" (
  "item_id" UUID NOT NULL,
  "published_at" TIMESTAMPTZ(3) NOT NULL,
  -- What one can choose: "kind:photo", "place:12", "area:GAB29", "decade:1900", "form:story". See facetsOf().
  "facets" TEXT[] NOT NULL,
  -- The stems of all words, made in packages/domain. A: title. B: people. C: places and description. D: texts.
  "words" TSVECTOR NOT NULL,
  -- After a month it is written again, because names become public with the years, and places get other names.
  "asked_at" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "archive_entry_pkey" PRIMARY KEY ("item_id"),
  CONSTRAINT "archive_entry_can_be_chosen" CHECK (cardinality("facets") > 0)
);
ALTER TABLE "archive_entry" ADD CONSTRAINT "archive_entry_item_id_fkey"
  FOREIGN KEY ("item_id") REFERENCES "archive_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "archive_entry_facets_words_idx" ON "archive_entry" USING GIN ("facets", "words");
CREATE INDEX "archive_entry_published_at_item_id_idx" ON "archive_entry"("published_at" DESC, "item_id" DESC);
CREATE INDEX "archive_entry_asked_at_idx" ON "archive_entry"("asked_at");

ALTER TABLE archive_entry ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
GRANT SELECT ON archive_entry TO rodnapamet_app;
CREATE POLICY everybody_sees ON archive_entry FOR SELECT TO rodnapamet_app USING (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON archive_entry TO rodnapamet_system;
CREATE POLICY system_keeps ON archive_entry FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY owner_forgets ON archive_entry FOR ALL TO rodnapamet_owner USING (true);

-- The worker writes the row anew whenever something has changed that stands in it.
CREATE POLICY owner_tells_of_changed_items ON outbox FOR INSERT TO rodnapamet_owner
  WITH CHECK (name = 'archive_item.to_index' AND member_id IS NULL);
CREATE FUNCTION tell_of_item_to_index(item uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  INSERT INTO public.outbox (id, aggregate_type, aggregate_id, name, data, member_id)
  SELECT gen_random_uuid(), 'archive_item', item, 'archive_item.to_index', '{}', NULL
  WHERE EXISTS (SELECT FROM public.archive_item WHERE id = item AND state = 'published')
$$;

-- What is not published any more cannot be found from this moment on, whoever has hidden it and whatever the worker does.
CREATE FUNCTION keep_entry_of_item() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF NEW.state = 'published' THEN
    PERFORM public.tell_of_item_to_index(NEW.id);
  ELSE
    DELETE FROM public.archive_entry WHERE item_id = NEW.id;
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER archive_item_is_found AFTER UPDATE OF state ON archive_item
  FOR EACH ROW WHEN (NEW.state <> OLD.state AND 'published' IN (NEW.state, OLD.state))
  EXECUTE FUNCTION keep_entry_of_item();

-- A name that is doubtful again goes at once. Every other change can wait for the worker.
CREATE FUNCTION keep_entry_of_mention() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF OLD.confirmed_by IS NOT NULL THEN
    DELETE FROM public.archive_entry WHERE item_id = OLD.item_id;
  END IF;
  PERFORM public.tell_of_item_to_index(OLD.item_id);
  RETURN NULL;
END
$$;
CREATE TRIGGER person_mention_is_found AFTER UPDATE OF confirmed_by, name, born_in, died_in, declared OR DELETE ON person_mention
  FOR EACH ROW EXECUTE FUNCTION keep_entry_of_mention();

-- Somebody has put the text of a page right, or has compared it with the picture. No program writes here.
CREATE FUNCTION keep_entry_of_text() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  PERFORM public.tell_of_item_to_index(file.item_id) FROM public.archive_file AS file WHERE file.id = NEW.file_id;
  RETURN NULL;
END
$$;
CREATE TRIGGER text_version_is_found AFTER INSERT ON text_version
  FOR EACH ROW EXECUTE FUNCTION keep_entry_of_text();

-- What is written on its pages, or said in it: only what a person has compared with them, or has typed themselves. What
-- only a program has read can say of somebody what nobody has written (ADR 0046).
CREATE FUNCTION texts_to_find(asked uuid) RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT coalesce(latest.body, text.body)
  FROM public.archive_item AS item
  JOIN public.archive_file AS file ON file.item_id = item.id AND file.state = 'ready'
  JOIN public.archive_text AS text ON text.file_id = file.id
  LEFT JOIN LATERAL (
    SELECT version.body, version.is_checked FROM public.text_version AS version
    WHERE version.file_id = text.file_id AND version.page = text.page
    ORDER BY version.number DESC LIMIT 1
  ) AS latest ON true
  WHERE item.id = asked AND item.state = 'published'
    AND (latest.is_checked OR (file.reading IS NULL AND file.heard_until IS NULL))
  ORDER BY file.position, file.id, text.page
$$;
GRANT EXECUTE ON FUNCTION texts_to_find(uuid) TO rodnapamet_app;

-- What the list of results shows of each. Only what is published at this moment comes back, so an entry that has stayed
-- behind shows nothing.
CREATE FUNCTION found_to_show(asked uuid[])
RETURNS TABLE (
  id uuid, kind item_kind, title text, description text, dated text, date_edtf text, calendar calendar,
  settlements text[], width integer, height integer, seconds integer
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT item.id, item.kind, item.title, item.description, item.dated, item.date_edtf, item.calendar,
    ARRAY(
      SELECT its.settlement FROM public.archive_item_settlement AS its
      WHERE its.item_id = item.id ORDER BY its.settlement
    ),
    first.width, first.height,
    (SELECT sum(sound.seconds)::integer FROM public.archive_file AS sound
     WHERE sound.item_id = item.id AND sound.state = 'ready')
  FROM public.archive_item AS item
  LEFT JOIN LATERAL (
    SELECT file.width, file.height FROM public.archive_file AS file
    WHERE file.item_id = item.id AND file.state = 'ready' AND file.width IS NOT NULL
    ORDER BY file.position, file.id LIMIT 1
  ) AS first ON true
  WHERE item.id = ANY (asked) AND item.state = 'published'
$$;
GRANT EXECUTE ON FUNCTION found_to_show(uuid[]) TO rodnapamet_app;

-- Everything that is published already.
INSERT INTO outbox (id, aggregate_type, aggregate_id, name, data, member_id)
SELECT gen_random_uuid(), 'archive_item', id, 'archive_item.to_index', '{}', NULL FROM archive_item WHERE state = 'published';
