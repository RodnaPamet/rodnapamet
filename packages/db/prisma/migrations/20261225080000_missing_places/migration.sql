-- Step 4.6: members tell us of places that our list does not have. ADR 0034.

CREATE TABLE "missing_place" (
  "id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "kind" "settlement_kind" NOT NULL,
  "status" "settlement_status" NOT NULL,
  "near" TEXT NOT NULL,
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "history" TEXT,
  "source" TEXT NOT NULL,
  "sent_at" TIMESTAMPTZ(3) NOT NULL,
  "state" "correction_state" NOT NULL DEFAULT 'waiting',
  "decided_at" TIMESTAMPTZ(3),
  "decided_by" UUID,
  "reason" TEXT,
  "became" TEXT,

  CONSTRAINT "missing_place_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "missing_place_has_a_name" CHECK (length("name") BETWEEN 1 AND 100),
  CONSTRAINT "missing_place_has_a_source" CHECK (length("source") BETWEEN 5 AND 300),
  CONSTRAINT "missing_place_history_fits" CHECK (length("history") BETWEEN 20 AND 3000),
  CONSTRAINT "missing_place_point_is_whole" CHECK (("latitude" IS NULL) = ("longitude" IS NULL)),
  -- The same holds for the settlement that it can become.
  CONSTRAINT "missing_place_existing_is_found" CHECK ("status" <> 'existing' OR "latitude" IS NOT NULL),
  CONSTRAINT "missing_place_is_not_a_part" CHECK ("status" <> 'merged'),
  CONSTRAINT "missing_place_is_decided_by_somebody" CHECK (
    ("state" = 'waiting') = ("decided_at" IS NULL) AND ("decided_at" IS NULL) = ("decided_by" IS NULL)
  ),
  CONSTRAINT "missing_place_is_declined_with_a_reason" CHECK (
    ("state" = 'declined') = ("reason" IS NOT NULL)
  ),
  CONSTRAINT "missing_place_accepted_became_one" CHECK (("state" = 'accepted') = ("became" IS NOT NULL))
);

CREATE INDEX "missing_place_member_id_sent_at_idx" ON "missing_place"("member_id", "sent_at");
CREATE INDEX "missing_place_near_idx" ON "missing_place"("near");
CREATE INDEX "missing_place_became_idx" ON "missing_place"("became");
-- Those that somebody still has to read, the oldest first.
CREATE INDEX "missing_place_waiting" ON "missing_place"("sent_at", "id") WHERE "state" = 'waiting';

ALTER TABLE "missing_place" ADD CONSTRAINT "missing_place_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "missing_place" ADD CONSTRAINT "missing_place_near_fkey"
  FOREIGN KEY ("near") REFERENCES "settlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "missing_place" ADD CONSTRAINT "missing_place_became_fkey"
  FOREIGN KEY ("became") REFERENCES "settlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE missing_place ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- missing_place: members write their own and see what became of it, but not who decided.
GRANT SELECT (id, member_id, name, kind, status, near, latitude, longitude, history, source, sent_at,
    state, decided_at, reason, became),
  INSERT (id, member_id, name, kind, status, near, latitude, longitude, history, source, sent_at,
    state)
  ON missing_place TO rodnapamet_app;
CREATE POLICY member_sees ON missing_place FOR SELECT TO rodnapamet_app
  USING (member_id = viewer_id());
CREATE POLICY member_suggests ON missing_place FOR INSERT TO rodnapamet_app
  WITH CHECK (member_id = viewer_id() AND state = 'waiting');
GRANT SELECT, UPDATE (state, decided_at, decided_by, reason, became)
  ON missing_place TO rodnapamet_system;
CREATE POLICY system_keeps ON missing_place FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY owner_reads ON missing_place FOR SELECT TO rodnapamet_owner USING (true);

-- The first version of a page has no reason if it comes from our lists. That of a place which a member
-- told us of says from where they know it.
ALTER TABLE "settlement_version" DROP CONSTRAINT "settlement_version_has_a_reason";
ALTER TABLE "settlement_version" ADD CONSTRAINT "settlement_version_has_a_reason" CHECK (
  CASE WHEN "number" = 1
    THEN "restored" IS NULL AND ("source" IS NULL OR "settlement"::integer >= 30000)
    ELSE ("source" IS NULL) <> ("restored" IS NULL) END
);

-- Who declined one names the place next to it, because it has no page of its own.
ALTER TABLE "audit_log" ADD CONSTRAINT "a_missing_place_is_named" CHECK (
  "action" NOT IN ('place_added', 'place_declined')
    OR ("member_id" IS NOT NULL AND "settlement" IS NOT NULL)
);
