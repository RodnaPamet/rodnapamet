-- What everybody can see of an item that is published. ADR 0047. The site reads it through these functions only,
-- because the policies of the tables let a member see their own items and nobody else's. An item that is not there,
-- not published yet or hidden gives nothing, so nobody can tell these apart. Who has brought it, what they have told
-- only our team about its author, whether somebody living is on it, and that a family has the original stay here.
CREATE FUNCTION item_to_show(asked uuid)
RETURNS TABLE (
  kind item_kind, title text, description text, dated text, date_edtf text, calendar calendar,
  institution text, source text, rights item_rights, language text, settlements text[]
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT item.kind, item.title, item.description, item.dated, item.date_edtf, item.calendar,
    item.institution, item.source, item.rights, item.language,
    ARRAY(
      SELECT its.settlement FROM public.archive_item_settlement AS its
      WHERE its.item_id = item.id ORDER BY its.settlement
    )
  FROM public.archive_item AS item
  WHERE item.id = asked AND item.state = 'published'
$$;

-- Everybody who is mentioned in it, also those who may be alive. packages/domain decides whose name is shown, and
-- nothing of the others goes any further: see redactMentions().
CREATE FUNCTION mentions_to_judge(asked uuid)
RETURNS TABLE (
  id uuid, role mention_role, name text, declared declared_status, declared_by uuid, confirmed_by uuid,
  born_in smallint, died_in smallint, x smallint, y smallint, second integer
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT mention.id, mention.role, mention.name, mention.declared, mention.declared_by, mention.confirmed_by,
    mention.born_in, mention.died_in, mention.x, mention.y, mention.second
  FROM public.person_mention AS mention
  JOIN public.archive_item AS item ON item.id = mention.item_id
  WHERE item.id = asked AND item.state = 'published'
$$;

-- Its pictures one after another. "first" is the number that the first page of a file has in the whole item.
CREATE FUNCTION pictures_to_show(asked uuid)
RETURNS TABLE (file uuid, first integer, pages smallint, width integer, height integer, reading reading_state)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT file.id,
    (1 + coalesce(sum(coalesce(file.pages, 1)) OVER (
      ORDER BY file.position, file.id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
    ), 0))::integer,
    file.pages, file.width, file.height, file.reading
  FROM public.archive_file AS file
  JOIN public.archive_item AS item ON item.id = file.item_id
  WHERE item.id = asked AND item.state = 'published' AND file.state = 'ready' AND file.width IS NOT NULL
$$;

-- What a program has read on a page.
CREATE FUNCTION text_to_show(asked uuid, page integer) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT text.body
  FROM public.archive_text AS text
  JOIN public.archive_file AS file ON file.id = text.file_id
  JOIN public.archive_item AS item ON item.id = file.item_id
  WHERE text.file_id = asked AND text.page = text_to_show.page
    AND file.state = 'ready' AND item.state = 'published'
$$;

GRANT EXECUTE ON FUNCTION item_to_show(uuid), mentions_to_judge(uuid), pictures_to_show(uuid),
  text_to_show(uuid, integer) TO rodnapamet_app;
