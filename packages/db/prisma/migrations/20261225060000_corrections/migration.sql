-- Not used in this migration: PostgreSQL knows a new value only when the migration that adds it is over.
ALTER TYPE "place_name_source" ADD VALUE 'members';

-- What members have told us about a place, and how often its page has changed because of them.
ALTER TABLE "settlement"
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "history" TEXT,
  ADD COLUMN "history_source" TEXT;
ALTER TABLE "settlement"
  ADD CONSTRAINT "settlement_history_has_a_source" CHECK (("history" IS NULL) = ("history_source" IS NULL)),
  -- The number of a version grows, so a page with the number 1 is as our lists have it.
  ADD CONSTRAINT "settlement_version_counts" CHECK ("version" >= 1);
-- To find the few pages that a new list must leave as they are.
CREATE INDEX "settlement_corrected" ON "settlement"("id") WHERE "version" > 1;

CREATE TABLE "settlement_version" (
  "settlement" TEXT NOT NULL,
  "number" INTEGER NOT NULL,
  "content" JSONB NOT NULL,
  "source" TEXT,
  "restored" INTEGER,
  "made_at" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "settlement_version_pkey" PRIMARY KEY ("settlement", "number"),
  -- What follows holds even if our code is wrong. Only the first version comes from nobody here.
  CONSTRAINT "settlement_version_has_a_reason" CHECK (
    CASE WHEN "number" = 1 THEN "source" IS NULL AND "restored" IS NULL
      ELSE ("source" IS NULL) <> ("restored" IS NULL) END
  ),
  CONSTRAINT "settlement_version_restores_an_older_one" CHECK ("restored" BETWEEN 1 AND "number" - 1)
);

ALTER TABLE "settlement_version" ADD CONSTRAINT "settlement_version_settlement_fkey"
  FOREIGN KEY ("settlement") REFERENCES "settlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TYPE "correction_state" AS ENUM ('waiting', 'accepted', 'declined');

CREATE TABLE "correction" (
  "id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "settlement" TEXT NOT NULL,
  "changes" JSONB NOT NULL,
  "source" TEXT NOT NULL,
  "sent_at" TIMESTAMPTZ(3) NOT NULL,
  "state" "correction_state" NOT NULL DEFAULT 'waiting',
  "decided_at" TIMESTAMPTZ(3),
  "decided_by" UUID,
  "reason" TEXT,

  CONSTRAINT "correction_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "correction_has_a_source" CHECK (length("source") BETWEEN 5 AND 300),
  CONSTRAINT "correction_is_decided_by_somebody" CHECK (
    ("state" = 'waiting') = ("decided_at" IS NULL) AND ("decided_at" IS NULL) = ("decided_by" IS NULL)
  ),
  -- Whoever took the trouble to write hears why it was in vain.
  CONSTRAINT "correction_is_declined_with_a_reason" CHECK (("state" = 'declined') = ("reason" IS NOT NULL))
);

CREATE INDEX "correction_member_id_sent_at_idx" ON "correction"("member_id", "sent_at");
CREATE INDEX "correction_settlement_idx" ON "correction"("settlement");
-- Those that somebody still has to read, the oldest first.
CREATE INDEX "correction_waiting" ON "correction"("sent_at", "id") WHERE "state" = 'waiting';

ALTER TABLE "correction" ADD CONSTRAINT "correction_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "correction" ADD CONSTRAINT "correction_settlement_fkey"
  FOREIGN KEY ("settlement") REFERENCES "settlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE settlement_version ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE correction ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- settlement_version: only for those who decide what a page says. A text that was taken off a page
-- must not be found here by everybody. No version ever changes.
GRANT SELECT, INSERT ON settlement_version TO rodnapamet_system;
CREATE POLICY system_keeps ON settlement_version FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY owner_reads ON settlement_version FOR SELECT TO rodnapamet_owner USING (true);

-- correction: members write their own and see what became of them, but not who decided it.
GRANT SELECT (id, member_id, settlement, changes, source, sent_at, state, decided_at, reason),
  INSERT (id, member_id, settlement, changes, source, sent_at, state)
  ON correction TO rodnapamet_app;
CREATE POLICY member_sees ON correction FOR SELECT TO rodnapamet_app USING (member_id = viewer_id());
CREATE POLICY member_suggests ON correction FOR INSERT TO rodnapamet_app
  WITH CHECK (member_id = viewer_id() AND state = 'waiting');
GRANT SELECT, UPDATE (state, decided_at, decided_by, reason) ON correction TO rodnapamet_system;
CREATE POLICY system_keeps ON correction FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY owner_reads ON correction FOR SELECT TO rodnapamet_owner USING (true);

-- The page of which settlement somebody changed or left as it was.
ALTER TABLE "audit_log" ADD COLUMN "settlement" TEXT;
ALTER TABLE "audit_log" ADD CONSTRAINT "a_changed_page_is_named" CHECK (
  "action" NOT IN ('correction_accepted', 'correction_declined', 'page_restored')
    OR ("member_id" IS NOT NULL AND "settlement" IS NOT NULL)
);
GRANT INSERT (settlement) ON audit_log TO rodnapamet_app, rodnapamet_system;
