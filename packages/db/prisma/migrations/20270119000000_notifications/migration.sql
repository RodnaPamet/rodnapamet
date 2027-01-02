CREATE TYPE "notification_kind" AS ENUM (
  'item_published', 'item_sent_back', 'item_unreadable', 'item_hidden', 'draft_ending', 'text_corrected',
  'correction_accepted', 'correction_declined', 'text_correction_accepted', 'text_correction_declined',
  'place_added', 'place_declined', 'steward_declined'
);
CREATE TYPE "notification_topic" AS ENUM ('items', 'suggestions');
CREATE TYPE "notification_channel" AS ENUM ('email', 'push');
CREATE TYPE "notification_pace" AS ENUM ('at_once', 'daily', 'never');
CREATE TYPE "push_platform" AS ENUM ('ios', 'android');

CREATE TABLE "notification" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  "member_id" UUID NOT NULL,
  "kind" "notification_kind" NOT NULL,
  "item_id" UUID,
  "settlement" TEXT,
  "seen_at" TIMESTAMPTZ(3),

  CONSTRAINT "notification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notification_is_about_one_thing" CHECK (num_nonnulls("item_id", "settlement") = 1)
);

-- One letter, or later one message on a telephone. What it tells stands in notification_delivery.
CREATE TABLE "notification_round" (
  "id" UUID NOT NULL,
  "made_at" TIMESTAMPTZ(3) NOT NULL,
  "member_id" UUID NOT NULL,
  "channel" "notification_channel" NOT NULL,
  "told_at" TIMESTAMPTZ(3),

  CONSTRAINT "notification_round_pkey" PRIMARY KEY ("id")
);

-- The key is what keeps us from telling the same thing twice in the same way.
CREATE TABLE "notification_delivery" (
  "notification_id" UUID NOT NULL,
  "channel" "notification_channel" NOT NULL,
  "member_id" UUID NOT NULL,
  "due_at" TIMESTAMPTZ(3) NOT NULL,
  "round_id" UUID,

  CONSTRAINT "notification_delivery_pkey" PRIMARY KEY ("notification_id", "channel")
);

CREATE TABLE "notification_wish" (
  "member_id" UUID NOT NULL,
  "topic" "notification_topic" NOT NULL,
  "channel" "notification_channel" NOT NULL,
  "pace" "notification_pace" NOT NULL,

  CONSTRAINT "notification_wish_pkey" PRIMARY KEY ("member_id", "topic", "channel")
);

CREATE TABLE "quiet_hours" (
  "member_id" UUID NOT NULL,
  "time_zone" TEXT NOT NULL,
  "from_hour" SMALLINT NOT NULL,
  "until_hour" SMALLINT NOT NULL,

  CONSTRAINT "quiet_hours_pkey" PRIMARY KEY ("member_id"),
  CONSTRAINT "quiet_hours_are_of_a_day" CHECK ("from_hour" BETWEEN 0 AND 23 AND "until_hour" BETWEEN 0 AND 23),
  CONSTRAINT "quiet_hours_have_a_zone" CHECK (char_length("time_zone") BETWEEN 1 AND 64)
);

-- Goes with the session. So a telephone from which somebody has signed out tells nothing any more.
CREATE TABLE "push_device" (
  "session_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "platform" "push_platform" NOT NULL,
  "token" TEXT NOT NULL,
  "added_at" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "push_device_pkey" PRIMARY KEY ("session_id"),
  CONSTRAINT "push_device_has_a_token" CHECK (char_length("token") BETWEEN 10 AND 4096)
);

CREATE UNIQUE INDEX "notification_id_member_id_key" ON "notification"("id", "member_id");
CREATE INDEX "notification_member_id_created_at_idx" ON "notification"("member_id", "created_at");
CREATE INDEX "notification_item_id_kind_idx" ON "notification"("item_id", "kind");
CREATE INDEX "notification_settlement_idx" ON "notification"("settlement");
CREATE INDEX "notification_created_at_idx" ON "notification"("created_at");
CREATE UNIQUE INDEX "notification_round_id_member_id_channel_key" ON "notification_round"("id", "member_id", "channel");
CREATE INDEX "notification_round_member_id_idx" ON "notification_round"("member_id");
CREATE INDEX "notification_round_made_at_idx" ON "notification_round"("made_at");
CREATE INDEX "notification_delivery_round_id_due_at_idx" ON "notification_delivery"("round_id", "due_at");
CREATE INDEX "notification_delivery_member_id_idx" ON "notification_delivery"("member_id");
CREATE UNIQUE INDEX "session_id_member_id_key" ON "session"("id", "member_id");
CREATE UNIQUE INDEX "push_device_token_key" ON "push_device"("token");
CREATE INDEX "push_device_member_id_idx" ON "push_device"("member_id");

ALTER TABLE "notification" ADD CONSTRAINT "notification_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notification" ADD CONSTRAINT "notification_item_id_fkey"
  FOREIGN KEY ("item_id") REFERENCES "archive_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notification" ADD CONSTRAINT "notification_settlement_fkey"
  FOREIGN KEY ("settlement") REFERENCES "settlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "notification_round" ADD CONSTRAINT "notification_round_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notification_delivery" ADD CONSTRAINT "notification_delivery_notification_id_member_id_fkey"
  FOREIGN KEY ("notification_id", "member_id") REFERENCES "notification"("id", "member_id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notification_delivery" ADD CONSTRAINT "notification_delivery_round_id_member_id_channel_fkey"
  FOREIGN KEY ("round_id", "member_id", "channel") REFERENCES "notification_round"("id", "member_id", "channel")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notification_wish" ADD CONSTRAINT "notification_wish_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "quiet_hours" ADD CONSTRAINT "quiet_hours_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "push_device" ADD CONSTRAINT "push_device_session_id_member_id_fkey"
  FOREIGN KEY ("session_id", "member_id") REFERENCES "session"("id", "member_id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE notification ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE notification_round ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE notification_delivery ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE notification_wish ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE quiet_hours ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE push_device ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- notification: members see what we have for them, and that they have seen it.
GRANT SELECT, UPDATE (seen_at) ON notification TO rodnapamet_app;
CREATE POLICY member_sees ON notification FOR SELECT TO rodnapamet_app USING (member_id = viewer_id());
CREATE POLICY member_has_seen ON notification FOR UPDATE TO rodnapamet_app USING (member_id = viewer_id());
GRANT SELECT, INSERT, DELETE ON notification TO rodnapamet_system;
CREATE POLICY system_tells ON notification FOR ALL TO rodnapamet_system USING (true);

-- notification_round, notification_delivery: nobody but the worker, which writes the letters.
GRANT SELECT, INSERT, UPDATE (told_at), DELETE ON notification_round TO rodnapamet_system;
CREATE POLICY system_tells ON notification_round FOR ALL TO rodnapamet_system USING (true);
GRANT SELECT, INSERT, UPDATE (round_id, due_at), DELETE ON notification_delivery TO rodnapamet_system;
CREATE POLICY system_tells ON notification_delivery FOR ALL TO rodnapamet_system USING (true);

-- notification_wish, quiet_hours: members decide. The system also writes a wish, for the link in a letter.
GRANT SELECT, INSERT, UPDATE (pace) ON notification_wish TO rodnapamet_app, rodnapamet_system;
CREATE POLICY member_decides ON notification_wish FOR ALL TO rodnapamet_app USING (member_id = viewer_id());
CREATE POLICY system_keeps ON notification_wish FOR ALL TO rodnapamet_system USING (true);
GRANT SELECT, INSERT, UPDATE (time_zone, from_hour, until_hour) ON quiet_hours TO rodnapamet_app;
CREATE POLICY member_decides ON quiet_hours FOR ALL TO rodnapamet_app USING (member_id = viewer_id());
GRANT SELECT ON quiet_hours TO rodnapamet_system;
CREATE POLICY system_reads ON quiet_hours FOR SELECT TO rodnapamet_system USING (true);

-- push_device: members see how many they have. The token can have belonged to somebody else, so the system writes it.
GRANT SELECT (session_id, member_id, platform, added_at) ON push_device TO rodnapamet_app;
CREATE POLICY member_sees ON push_device FOR SELECT TO rodnapamet_app USING (member_id = viewer_id());
GRANT SELECT, INSERT, DELETE ON push_device TO rodnapamet_system;
CREATE POLICY system_keeps ON push_device FOR ALL TO rodnapamet_system USING (true);
