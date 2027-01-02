-- What one of us takes away because it may be evidence of a crime against the life or the safety of somebody. ADR 0062.

CREATE TABLE "item_seal" (
  -- The item is gone for everybody, and its number stays.
  "item_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "sealed_at" TIMESTAMPTZ(3) NOT NULL,
  "sealed_by" UUID NOT NULL,
  "explanation" TEXT NOT NULL,
  -- Everything that we knew about the item and about whoever brought it.
  "kept" JSONB NOT NULL,
  -- Their originals stay in the storage for as long as this row is here.
  "files" UUID[] NOT NULL,
  "keep_until" DATE NOT NULL,
  -- When our mailbox was told of it.
  "handed_over_at" TIMESTAMPTZ(3),

  CONSTRAINT "item_seal_pkey" PRIMARY KEY ("item_id"),
  CONSTRAINT "item_seal_is_not_by_the_contributor" CHECK ("sealed_by" <> "member_id"),
  CONSTRAINT "item_seal_is_explained" CHECK (char_length("explanation") BETWEEN 20 AND 2000),
  CONSTRAINT "item_seal_ends_after_it_began" CHECK ("keep_until" > "sealed_at"::DATE)
);
CREATE INDEX "item_seal_keep_until_idx" ON "item_seal"("keep_until");

ALTER TABLE item_seal ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- The site and the worker can seal something and can never look at it again. Only whoever has the key of the owner can.
GRANT INSERT, DELETE, SELECT (item_id, member_id, sealed_at, sealed_by, files, keep_until, handed_over_at),
  UPDATE (handed_over_at) ON item_seal TO rodnapamet_system;
CREATE POLICY system_seals ON item_seal FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY owner_opens ON item_seal FOR ALL TO rodnapamet_owner USING (true);

-- When the time is over, the worker takes the originals away as it does with every file whose row is gone.
CREATE FUNCTION tell_of_unsealed_files() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  INSERT INTO public.outbox (id, aggregate_type, aggregate_id, name, data, member_id)
  SELECT gen_random_uuid(), 'archive_file', file, 'archive_file.gone', '{}', NULL FROM unnest(OLD.files) AS file;
  RETURN NULL;
END
$$;
CREATE TRIGGER item_seal_is_over AFTER DELETE ON item_seal
  FOR EACH ROW EXECUTE FUNCTION tell_of_unsealed_files();

-- After an older copy of the database has come back, what was removed since is there again. So every removal is also
-- written down beside the files, as the end of a profile is: docs/procedures/restore.md.
CREATE POLICY owner_tells_of_removed_items ON outbox FOR INSERT TO rodnapamet_owner
  WITH CHECK (name = 'archive_item.removed' AND member_id IS NULL);
CREATE FUNCTION tell_of_removed_item() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  INSERT INTO public.outbox (id, aggregate_type, aggregate_id, name, data, member_id)
  VALUES (gen_random_uuid(), 'archive_item', NEW.id, 'archive_item.removed', '{}', NULL);
  RETURN NULL;
END
$$;
-- Nobody but its owner has ever seen a draft that was not sent.
CREATE TRIGGER archive_item_is_removed AFTER UPDATE OF state ON archive_item
  FOR EACH ROW WHEN (NEW.state = 'removed' AND OLD.state <> 'removed' AND OLD.sent_at IS NOT NULL)
  EXECUTE FUNCTION tell_of_removed_item();
