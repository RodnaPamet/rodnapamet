-- What everybody can hear of a recording that is published, and read beside it. ADR 0054. The site reads it through
-- these functions only, as it does with pictures: see 20270102000000_items_for_everybody.

-- Its parts one after another. Where it is muted, the site flattens the wave before anybody sees it.
CREATE FUNCTION sounds_to_show(asked uuid)
RETURNS TABLE (file uuid, part integer, seconds integer, wave bytea, muted integer[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT file.id, (row_number() OVER (ORDER BY file.position, file.id))::integer, file.seconds, file.wave, file.muted
  FROM public.archive_file AS file
  JOIN public.archive_item AS item ON item.id = file.item_id
  WHERE item.id = asked AND item.state = 'published' AND file.state = 'ready' AND file.seconds IS NOT NULL
$$;

-- What kind of talk it is.
CREATE FUNCTION interview_to_show(asked uuid) RETURNS TABLE (form interview_form, story story_kind)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT item.interview, item.story FROM public.archive_item AS item
  WHERE item.id = asked AND item.state = 'published' AND item.interview IS NOT NULL
$$;

-- Where each question or story begins.
CREATE FUNCTION chapters_to_show(asked uuid)
RETURNS TABLE (part integer, second integer, question smallint, title text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT sound.part, chapter.second, chapter.question, chapter.title
  FROM public.recording_chapter AS chapter
  JOIN public.sounds_to_show(asked) AS sound ON sound.file = chapter.file_id
$$;

-- Everybody who speaks in it, beside their rows in mentions_to_judge(). packages/domain decides what is shown of
-- each: see redactSpeakers(). "is_named": they have agreed to their name and have not changed their mind.
CREATE FUNCTION speakers_to_judge(asked uuid)
RETURNS TABLE (
  mention uuid, place smallint, age smallint, relation speaker_relation, home text, shown_as speaker_shown_as,
  is_named boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT who.id, who.position, who.age, who.relation, who.home, who.shown_as,
    EXISTS (
      SELECT FROM public.consent AS named
      WHERE named.id = who.named_id
        AND NOT EXISTS (SELECT FROM public.consent_withdrawal WHERE consent_id = named.id)
    )
  FROM public.speaker AS who
  JOIN public.archive_item AS item ON item.id = who.item_id
  WHERE item.id = asked AND item.state = 'published'
$$;
-- The function asks as the owner of the tables, who sees no other consents than these.
CREATE POLICY owner_reads_names ON consent FOR SELECT TO rodnapamet_owner USING (purpose = 'named');
CREATE POLICY owner_reads_names ON consent_withdrawal FOR SELECT TO rodnapamet_owner USING (
  EXISTS (SELECT FROM consent WHERE id = consent_id AND purpose = 'named')
);

GRANT EXECUTE ON FUNCTION sounds_to_show(uuid), interview_to_show(uuid), chapters_to_show(uuid),
  speakers_to_judge(uuid) TO rodnapamet_app;
