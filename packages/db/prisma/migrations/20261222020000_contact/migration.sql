CREATE TYPE "language" AS ENUM ('bg', 'en');

CREATE TABLE "contact_message" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "member_id" UUID DEFAULT viewer_id(),
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "language" "language" NOT NULL,
  "handed_over_at" TIMESTAMPTZ(3),
  "acknowledged_at" TIMESTAMPTZ(3),

  CONSTRAINT "contact_message_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "contact_message_created_at_idx" ON "contact_message"("created_at");
CREATE INDEX "contact_message_email_acknowledged_at_idx"
  ON "contact_message"("email", "acknowledged_at");
CREATE INDEX "contact_message_member_id_idx" ON "contact_message"("member_id");

-- Everyone may write to us, also without an account. Nobody but the system can read what they wrote,
-- and the system can not change it.
ALTER TABLE contact_message ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
GRANT INSERT (id, created_at, name, email, text, language) ON contact_message TO rodnapamet_app;
GRANT SELECT, UPDATE (handed_over_at, acknowledged_at), DELETE
  ON contact_message TO rodnapamet_system;
CREATE POLICY everyone_adds ON contact_message FOR INSERT TO rodnapamet_app
  WITH CHECK (member_id IS NOT DISTINCT FROM viewer_id());
CREATE POLICY system_delivers ON contact_message FOR ALL TO rodnapamet_system USING (true);

-- Until now only members could add events. A visitor can cause this one and no other.
CREATE POLICY visitor_writes_to_us ON outbox FOR INSERT TO rodnapamet_app
  WITH CHECK (viewer_id() IS NULL AND member_id IS NULL AND name = 'contact_message.sent');
