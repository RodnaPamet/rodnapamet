-- The files of the archive's items, while they are on their way to us and after that. The files themselves
-- lie in a storage. This table tells what was announced, and how far it has come. ADR 0037.
CREATE TYPE "file_state" AS ENUM ('awaited', 'arrived', 'ready', 'refused');

CREATE TABLE "archive_file" (
  "id" UUID NOT NULL,
  "item_id" UUID NOT NULL,
  -- The contributor, as in the item.
  "member_id" UUID NOT NULL,
  -- Which one it is in the item: the first page, the second.
  "position" SMALLINT NOT NULL,
  -- What the contributor's browser says that it is. Our programs look for themselves.
  "type" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  -- Computed by the browser before it sends, and by us from what has arrived.
  "fingerprint" BYTEA NOT NULL,
  "state" "file_state" NOT NULL DEFAULT 'awaited',
  -- Under which number the storage waits for the parts.
  "upload" TEXT,
  "begun_at" TIMESTAMPTZ(3) NOT NULL,
  -- When the contributor last went on sending. What nobody goes on with is forgotten.
  "touched_at" TIMESTAMPTZ(3) NOT NULL,
  "arrived_at" TIMESTAMPTZ(3),
  "checked_at" TIMESTAMPTZ(3),

  CONSTRAINT "archive_file_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "archive_file_position_counts" CHECK ("position" >= 1),
  CONSTRAINT "archive_file_type_is_one" CHECK ("type" ~ '^(application|audio|image)/[a-z0-9.+-]{1,60}$'),
  CONSTRAINT "archive_file_is_not_too_long" CHECK ("size" BETWEEN 1 AND 500 * 1024 * 1024),
  CONSTRAINT "archive_file_fingerprint_is_whole" CHECK (length("fingerprint") = 32),
  CONSTRAINT "archive_file_upload_fits" CHECK (length("upload") BETWEEN 1 AND 1000),
  CONSTRAINT "archive_file_times_fit_its_state" CHECK (
    ("arrived_at" IS NULL) = ("state" = 'awaited')
    AND ("checked_at" IS NULL) = ("state" IN ('awaited', 'arrived'))
  )
);

ALTER TABLE "archive_file" ADD CONSTRAINT "archive_file_item_id_member_id_fkey"
  FOREIGN KEY ("item_id", "member_id") REFERENCES "archive_item"("id", "member_id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- Whoever chooses the same file once more goes on with the upload that has begun.
CREATE UNIQUE INDEX "archive_file_item_id_fingerprint_key" ON "archive_file"("item_id", "fingerprint");
-- How much a member has stored already.
CREATE INDEX "archive_file_member_id_idx" ON "archive_file"("member_id");
CREATE INDEX "archive_file_on_its_way" ON "archive_file"("touched_at") WHERE "state" = 'awaited';
CREATE INDEX "archive_item_never_sent" ON "archive_item"("changed_at")
  WHERE "state" = 'draft' AND "sent_at" IS NULL;

ALTER TABLE archive_file ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- The policies say the same as canFileMove(): a member can tell only that a file has arrived. Whether it is
-- what it seems to be is for our programs to say.
GRANT SELECT,
  INSERT (id, item_id, member_id, position, type, size, fingerprint, state, begun_at, touched_at),
  UPDATE (state, upload, touched_at, arrived_at), DELETE
  ON archive_file TO rodnapamet_app;
CREATE POLICY member_sees ON archive_file FOR SELECT TO rodnapamet_app
  USING (member_id = viewer_id());
CREATE POLICY member_adds ON archive_file FOR INSERT TO rodnapamet_app
  WITH CHECK (member_id = viewer_id() AND state = 'awaited' AND EXISTS (
    SELECT FROM archive_item WHERE id = item_id AND state = 'draft'
  ));
CREATE POLICY member_sends ON archive_file FOR UPDATE TO rodnapamet_app
  USING (member_id = viewer_id() AND state = 'awaited' AND EXISTS (
    SELECT FROM archive_item WHERE id = item_id AND state = 'draft'
  ))
  WITH CHECK (member_id = viewer_id() AND state IN ('awaited', 'arrived'));
CREATE POLICY member_takes_out ON archive_file FOR DELETE TO rodnapamet_app
  USING (member_id = viewer_id() AND EXISTS (
    SELECT FROM archive_item WHERE id = item_id AND state IN ('draft', 'removed')
  ));

GRANT SELECT, UPDATE (state, checked_at), DELETE ON archive_file TO rodnapamet_system;
CREATE POLICY system_sees ON archive_file FOR SELECT TO rodnapamet_system USING (true);
CREATE POLICY system_checks ON archive_file FOR UPDATE TO rodnapamet_system
  USING (state = 'arrived') WITH CHECK (state IN ('ready', 'refused'));
CREATE POLICY system_removes ON archive_file FOR DELETE TO rodnapamet_system USING (true);
CREATE POLICY owner_reads ON archive_file FOR SELECT TO rodnapamet_owner USING (true);
