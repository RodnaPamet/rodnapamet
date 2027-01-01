-- What people have put right in the text of a page. ADR 0048. "archive_text" stays as a program has read it, and is
-- version 1. All later ones are here, each whole and none ever changed. If the text of a page goes, because its picture
-- shows something else now, they go with it.
CREATE TABLE "text_version" (
  "file_id" UUID NOT NULL,
  "page" SMALLINT NOT NULL,
  "number" INTEGER NOT NULL,
  "body" TEXT NOT NULL,
  -- Whether somebody has compared the whole page with its picture.
  "is_checked" BOOLEAN NOT NULL,
  -- The version that came back with this one.
  "restored" INTEGER,
  "made_at" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "text_version_pkey" PRIMARY KEY ("file_id", "page", "number"),
  CONSTRAINT "text_version_follows_the_program" CHECK ("number" >= 2),
  CONSTRAINT "text_version_fits" CHECK (length("body") <= 100000),
  CONSTRAINT "text_version_restores_an_older_one" CHECK ("restored" BETWEEN 1 AND "number" - 1)
);
ALTER TABLE "text_version" ADD CONSTRAINT "text_version_file_id_page_fkey"
  FOREIGN KEY ("file_id", "page") REFERENCES "archive_text"("file_id", "page") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "text_correction" (
  "id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "file_id" UUID NOT NULL,
  "page" SMALLINT NOT NULL,
  -- The version in which these lines were changed.
  "version" INTEGER NOT NULL,
  "changes" JSONB NOT NULL,
  -- Whether the member has compared the whole page with its picture.
  "is_whole" BOOLEAN NOT NULL,
  "sent_at" TIMESTAMPTZ(3) NOT NULL,
  "state" "correction_state" NOT NULL DEFAULT 'waiting',
  "decided_at" TIMESTAMPTZ(3),
  "decided_by" UUID,
  "reason" TEXT,
  -- The version that holds it.
  "became" INTEGER,

  CONSTRAINT "text_correction_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "text_correction_is_about_a_version" CHECK ("version" >= 1 AND "became" >= "version"),
  CONSTRAINT "text_correction_says_something" CHECK (
    jsonb_typeof("changes") = 'array' AND ("is_whole" OR "changes" <> '[]'::jsonb)
  ),
  CONSTRAINT "text_correction_is_decided_by_somebody" CHECK (
    ("state" = 'waiting') = ("decided_at" IS NULL) AND ("decided_at" IS NULL) = ("decided_by" IS NULL)
  ),
  CONSTRAINT "text_correction_is_declined_with_a_reason" CHECK (("state" = 'declined') = ("reason" IS NOT NULL)),
  CONSTRAINT "text_correction_is_accepted_into_a_version" CHECK (("state" = 'accepted') = ("became" IS NOT NULL))
);
ALTER TABLE "text_correction" ADD CONSTRAINT "text_correction_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "text_correction" ADD CONSTRAINT "text_correction_file_id_page_fkey"
  FOREIGN KEY ("file_id", "page") REFERENCES "archive_text"("file_id", "page") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "text_correction_member_id_sent_at_idx" ON "text_correction"("member_id", "sent_at");
CREATE INDEX "text_correction_file_id_page_idx" ON "text_correction"("file_id", "page");
-- Those that somebody still has to read, the oldest first. A member has one for a page: a later one takes its place.
CREATE INDEX "text_correction_waiting" ON "text_correction"("sent_at", "id") WHERE "state" = 'waiting';
CREATE UNIQUE INDEX "text_correction_waits_once" ON "text_correction"("member_id", "file_id", "page")
  WHERE "state" = 'waiting';

ALTER TABLE text_version ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE text_correction ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- Who may correct a text, and whether somebody has to look at it first, no policy can tell. So the site itself reads
-- and writes neither table.
GRANT SELECT, INSERT ON text_version TO rodnapamet_system;
CREATE POLICY system_keeps ON text_version FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY owner_reads ON text_version FOR SELECT TO rodnapamet_owner USING (true);
GRANT SELECT, INSERT, DELETE, UPDATE (state, decided_at, decided_by, reason, became)
  ON text_correction TO rodnapamet_system;
CREATE POLICY system_sees ON text_correction FOR SELECT TO rodnapamet_system USING (true);
CREATE POLICY system_takes ON text_correction FOR INSERT TO rodnapamet_system WITH CHECK (true);
-- What was decided stays decided, and a later one takes the place only of one that waits.
CREATE POLICY system_decides ON text_correction FOR UPDATE TO rodnapamet_system
  USING (state = 'waiting') WITH CHECK (true);
CREATE POLICY system_replaces ON text_correction FOR DELETE TO rodnapamet_system USING (state = 'waiting');
CREATE POLICY owner_reads ON text_correction FOR SELECT TO rodnapamet_owner USING (true);

-- What is written on a page, now as people have put it right.
CREATE OR REPLACE FUNCTION text_to_show(asked uuid, page integer) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT coalesce(latest.body, text.body)
  FROM public.archive_text AS text
  JOIN public.archive_file AS file ON file.id = text.file_id
  JOIN public.archive_item AS item ON item.id = file.item_id
  LEFT JOIN LATERAL (
    SELECT version.body FROM public.text_version AS version
    WHERE version.file_id = text.file_id AND version.page = text.page
    ORDER BY version.number DESC LIMIT 1
  ) AS latest ON true
  WHERE text.file_id = asked AND text.page = text_to_show.page
    AND file.state = 'ready' AND item.state = 'published'
$$;
-- Whether somebody has compared all that is written on a page with its picture. Nothing if there is no text to show.
CREATE FUNCTION text_is_checked(asked uuid, page integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT coalesce((
    SELECT version.is_checked FROM public.text_version AS version
    WHERE version.file_id = asked AND version.page = text_is_checked.page
    ORDER BY version.number DESC LIMIT 1
  ), false)
  WHERE public.text_to_show(asked, text_is_checked.page) IS NOT NULL
$$;
GRANT EXECUTE ON FUNCTION text_is_checked(uuid, integer) TO rodnapamet_app;
-- To find the page that somebody corrects by its number in the whole item.
GRANT EXECUTE ON FUNCTION pictures_to_show(uuid) TO rodnapamet_system;

-- What our team does to the text of an item names the item.
ALTER TABLE "audit_log" ADD CONSTRAINT "a_changed_text_is_named" CHECK (
  "action" NOT IN ('text_accepted', 'text_declined', 'text_restored')
    OR ("member_id" IS NOT NULL AND "subject_type" = 'item' AND "subject_id" IS NOT NULL)
);
