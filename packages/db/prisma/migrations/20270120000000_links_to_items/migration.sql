-- How often an item has been looked at. Nothing says when, or by whom.
CREATE TABLE "item_views" (
  "item_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "views" INTEGER NOT NULL,

  CONSTRAINT "item_views_pkey" PRIMARY KEY ("item_id"),
  CONSTRAINT "item_views_begin_with_one" CHECK ("views" > 0)
);

-- The way to an item that its contributor has given to one other member. Whoever opens it first keeps it.
CREATE TABLE "item_link" (
  "id" UUID NOT NULL,
  "item_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "hash" BYTEA NOT NULL,
  "made_at" TIMESTAMPTZ(3) NOT NULL,
  "ends_at" TIMESTAMPTZ(3) NOT NULL,
  "opened_by" UUID,
  "opened_at" TIMESTAMPTZ(3),

  CONSTRAINT "item_link_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "item_link_keeps_only_a_hash" CHECK (octet_length("hash") = 32),
  CONSTRAINT "item_link_is_opened_by_somebody" CHECK (("opened_by" IS NULL) = ("opened_at" IS NULL)),
  CONSTRAINT "item_link_is_for_somebody_else" CHECK ("opened_by" <> "member_id")
);

CREATE UNIQUE INDEX "item_views_item_id_member_id_key" ON "item_views"("item_id", "member_id");
CREATE INDEX "item_views_member_id_idx" ON "item_views"("member_id");
CREATE UNIQUE INDEX "item_link_hash_key" ON "item_link"("hash");
CREATE INDEX "item_link_item_id_member_id_idx" ON "item_link"("item_id", "member_id");
CREATE INDEX "item_link_opened_by_idx" ON "item_link"("opened_by");
CREATE INDEX "item_link_ends_at_idx" ON "item_link"("ends_at");

ALTER TABLE "item_views" ADD CONSTRAINT "item_views_item_id_member_id_fkey"
  FOREIGN KEY ("item_id", "member_id") REFERENCES "archive_item"("id", "member_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "item_link" ADD CONSTRAINT "item_link_item_id_member_id_fkey"
  FOREIGN KEY ("item_id", "member_id") REFERENCES "archive_item"("id", "member_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "item_link" ADD CONSTRAINT "item_link_opened_by_fkey"
  FOREIGN KEY ("opened_by") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE item_views ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE item_link ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- Only the contributor reads the number, and it goes with the item. Only count_view() counts, which everybody may call.
GRANT SELECT, DELETE ON item_views TO rodnapamet_app;
CREATE POLICY member_sees ON item_views FOR ALL TO rodnapamet_app USING (member_id = viewer_id());
GRANT SELECT, DELETE ON item_views TO rodnapamet_system;
CREATE POLICY system_keeps ON item_views FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY owner_counts ON item_views FOR ALL TO rodnapamet_owner USING (true);

-- Nobody reads the hash. Opening a link is a matter of the system, because it does not belong to whoever opens it.
GRANT SELECT (id, item_id, member_id, made_at, ends_at, opened_at), INSERT (id, item_id, member_id, hash, made_at, ends_at), DELETE
  ON item_link TO rodnapamet_app;
CREATE POLICY member_gives ON item_link FOR ALL TO rodnapamet_app USING (member_id = viewer_id());
GRANT SELECT, INSERT, UPDATE (opened_by, opened_at), DELETE ON item_link TO rodnapamet_system;
CREATE POLICY system_opens ON item_link FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY owner_reads ON item_link FOR SELECT TO rodnapamet_owner USING (true);

CREATE FUNCTION count_view(asked UUID) RETURNS VOID
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  INSERT INTO public.item_views AS seen (item_id, member_id, views)
  SELECT item.id, item.member_id, 1 FROM public.archive_item AS item
  WHERE item.id = asked AND item.state = 'published' AND item.member_id IS DISTINCT FROM public.viewer_id()
  ON CONFLICT (item_id) DO UPDATE SET views = least(seen.views, 2147483646) + 1
$$;
GRANT EXECUTE ON FUNCTION count_view(UUID) TO rodnapamet_app;

-- Everybody else sees it, or nobody does before our team has looked again: then its contributor shows it to nobody.
CREATE FUNCTION can_be_given(item archive_item) RETURNS BOOLEAN
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, pg_temp
AS $$
  SELECT item.state IN ('draft', 'uploaded', 'processing', 'in_review') AND NOT item.watched AND item.title IS NOT NULL
$$;

-- Whether an item can be shown through the link that this transaction has named, and by which its viewer comes.
-- Whoever has not named any sees what everybody sees, also if somebody has given them a link.
CREATE FUNCTION is_behind_link(item archive_item) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT public.can_be_given(item) AND EXISTS (
    SELECT FROM public.item_link AS link
    WHERE link.id = nullif(current_setting('app.link_id', true), '')::uuid
      AND link.item_id = item.id AND link.opened_by = public.viewer_id()
  )
$$;

CREATE FUNCTION item_behind_link(asked UUID) RETURNS TABLE (item UUID, is_public BOOLEAN)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT item.id, item.state = 'published'
  FROM public.item_link AS link
  JOIN public.archive_item AS item ON item.id = link.item_id
  WHERE link.id = asked AND link.opened_by = public.viewer_id()
    AND (item.state = 'published' OR public.is_behind_link(item))
$$;
GRANT EXECUTE ON FUNCTION item_behind_link(UUID) TO rodnapamet_app;

-- What the contributor sees of the links to an item. Whoever opens one agrees to be named.
CREATE FUNCTION links_to_item(asked UUID)
RETURNS TABLE (id UUID, made_at TIMESTAMPTZ, ends_at TIMESTAMPTZ, opened_at TIMESTAMPTZ, opened_by TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT link.id, link.made_at, link.ends_at, link.opened_at, who.name
  FROM public.item_link AS link
  LEFT JOIN public.profile AS who ON who.member_id = link.opened_by
  WHERE link.item_id = asked AND link.member_id = public.viewer_id()
$$;
GRANT EXECUTE ON FUNCTION links_to_item(UUID) TO rodnapamet_app;

-- Members do not read by themselves that an item is watched: nothing but this tells them.
CREATE FUNCTION may_be_given(asked UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT EXISTS (
    SELECT FROM public.archive_item AS item
    WHERE item.id = asked AND item.member_id = public.viewer_id() AND public.can_be_given(item)
  )
$$;
GRANT EXECUTE ON FUNCTION may_be_given(UUID) TO rodnapamet_app;

-- As before, and also through a link.
CREATE OR REPLACE FUNCTION item_to_show(asked UUID)
RETURNS TABLE (
  kind item_kind, title TEXT, description TEXT, dated TEXT, date_edtf TEXT, calendar calendar, institution TEXT,
  source TEXT, rights item_rights, language TEXT, settlements TEXT[]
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
  WHERE item.id = asked AND (item.state = 'published' OR public.is_behind_link(item))
$$;

CREATE OR REPLACE FUNCTION mentions_to_judge(asked UUID)
RETURNS TABLE (
  id UUID, role mention_role, name TEXT, declared declared_status, declared_by UUID, confirmed_by UUID,
  born_in SMALLINT, died_in SMALLINT, x SMALLINT, y SMALLINT, second INTEGER
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT mention.id, mention.role, mention.name, mention.declared, mention.declared_by, mention.confirmed_by,
    mention.born_in, mention.died_in, mention.x, mention.y, mention.second
  FROM public.person_mention AS mention
  JOIN public.archive_item AS item ON item.id = mention.item_id
  WHERE item.id = asked AND (item.state = 'published' OR public.is_behind_link(item))
$$;

CREATE OR REPLACE FUNCTION speakers_to_judge(asked UUID)
RETURNS TABLE (
  mention UUID, place SMALLINT, age SMALLINT, relation speaker_relation, home TEXT, shown_as speaker_shown_as,
  is_named BOOLEAN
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
  WHERE item.id = asked AND (item.state = 'published' OR public.is_behind_link(item))
$$;

CREATE OR REPLACE FUNCTION interview_to_show(asked UUID)
RETURNS TABLE (form interview_form, story story_kind)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT item.interview, item.story FROM public.archive_item AS item
  WHERE item.id = asked AND (item.state = 'published' OR public.is_behind_link(item)) AND item.interview IS NOT NULL
$$;

-- Before an item is sent, our copies can still hold what its contributor wants to hide. Such a file is not shown.
CREATE OR REPLACE FUNCTION pictures_to_show(asked UUID)
RETURNS TABLE (file UUID, first INTEGER, pages SMALLINT, width INTEGER, height INTEGER, reading reading_state)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT file.id,
    (1 + coalesce(sum(coalesce(file.pages, 1)) OVER (
      ORDER BY file.position, file.id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
    ), 0))::integer,
    file.pages, file.width, file.height, file.reading
  FROM public.archive_file AS file
  JOIN public.archive_item AS item ON item.id = file.item_id
  WHERE item.id = asked AND file.state = 'ready' AND file.width IS NOT NULL
    AND (item.state = 'published' OR (file.hidden = file.veiled AND public.is_behind_link(item)))
$$;

CREATE OR REPLACE FUNCTION sounds_to_show(asked UUID)
RETURNS TABLE (file UUID, part INTEGER, seconds INTEGER, wave BYTEA, muted INTEGER[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT file.id, (row_number() OVER (ORDER BY file.position, file.id))::integer, file.seconds, file.wave, file.muted
  FROM public.archive_file AS file
  JOIN public.archive_item AS item ON item.id = file.item_id
  WHERE item.id = asked AND file.state = 'ready' AND file.seconds IS NOT NULL
    AND (item.state = 'published' OR (file.muted = file.silenced AND public.is_behind_link(item)))
$$;

-- The contributor sees everything before it is sent. Nobody else does.
CREATE OR REPLACE FUNCTION file_to_show(asked UUID, page INTEGER DEFAULT 1)
RETURNS TABLE (
  width INTEGER, height INTEGER, seconds INTEGER, is_own BOOLEAN, hidden SMALLINT[], muted INTEGER[], pages SMALLINT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT coalesce(leaf.width, file.width), coalesce(leaf.height, file.height), file.seconds, own.is_own,
    CASE WHEN own.before_others THEN '{}' ELSE file.hidden END,
    CASE WHEN own.before_others THEN '{}' ELSE file.muted END,
    file.pages
  FROM public.archive_file AS file
  JOIN public.archive_item AS item ON item.id = file.item_id
  CROSS JOIN LATERAL (
    SELECT viewed.is_own, viewed.is_own AND item.state IN ('draft', 'uploaded', 'processing') AS before_others
    FROM (SELECT file.member_id IS NOT DISTINCT FROM public.viewer_id()) AS viewed (is_own)
  ) AS own
  LEFT JOIN public.archive_page AS leaf ON leaf.file_id = file.id AND leaf.number = page
  WHERE file.id = asked AND file.state = 'ready'
    AND (
      item.state = 'published' OR own.is_own
      OR (file.hidden = file.veiled AND file.muted = file.silenced AND public.is_behind_link(item))
    )
    AND (leaf.number IS NOT NULL OR (page = 1 AND file.pages IS NULL))
$$;
