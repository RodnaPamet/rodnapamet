CREATE TYPE "request_subject" AS ENUM ('self', 'deceased', 'represented');
CREATE TYPE "request_wish" AS ENUM ('copy', 'correction', 'deletion', 'stop');
CREATE TYPE "request_outcome" AS ENUM ('done', 'refused');
CREATE TYPE "request_letter" AS ENUM ('confirm', 'received', 'extended', 'done', 'refused');

CREATE TABLE "data_request" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "language" "language" NOT NULL,
  "subject" "request_subject" NOT NULL,
  "person_name" TEXT,
  "wish" "request_wish" NOT NULL,
  "details" TEXT NOT NULL,
  "confirmed_at" TIMESTAMPTZ(3),
  "answer_by" DATE,
  "handed_over_at" TIMESTAMPTZ(3),
  "reminded_on" DATE,
  "extended_at" TIMESTAMPTZ(3),
  "extended_by" UUID,
  "extended_because" TEXT,
  "closed_at" TIMESTAMPTZ(3),
  "closed_by" UUID,
  "outcome" "request_outcome",
  "answer" TEXT,
  "letters" "request_letter"[],

  CONSTRAINT "data_request_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "data_request_email_is_lower" CHECK ("email" = lower("email")),
  CONSTRAINT "data_request_names_another_person"
    CHECK (("subject" = 'self') = ("person_name" IS NULL)),
  CONSTRAINT "data_request_counts_when_confirmed"
    CHECK (num_nonnulls("confirmed_at", "answer_by") IN (0, 2)),
  CONSTRAINT "data_request_is_extended_by_somebody"
    CHECK (num_nonnulls("extended_at", "extended_by", "extended_because") IN (0, 3)),
  CONSTRAINT "data_request_is_closed_by_somebody"
    CHECK (num_nonnulls("closed_at", "closed_by", "outcome", "answer") IN (0, 4)),
  CONSTRAINT "data_request_is_answered_when_confirmed"
    CHECK ("confirmed_at" IS NOT NULL OR num_nonnulls("extended_at", "closed_at") = 0)
);

CREATE INDEX "data_request_created_at_idx" ON "data_request"("created_at");
CREATE INDEX "data_request_email_created_at_idx" ON "data_request"("email", "created_at");
CREATE INDEX "data_request_answer_by_idx" ON "data_request"("answer_by");
CREATE INDEX "data_request_closed_at_idx" ON "data_request"("closed_at");

ALTER TABLE data_request ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- data_request: everybody may ask, with or without an account. Nobody but the system reads what they
-- asked, and nobody at all changes it: the system adds only what becomes of it.
GRANT INSERT (id, created_at, name, email, language, subject, person_name, wish, details)
  ON data_request TO rodnapamet_app;
GRANT SELECT, DELETE, UPDATE (confirmed_at, answer_by, handed_over_at, reminded_on, extended_at,
  extended_by, extended_because, closed_at, closed_by, outcome, answer, letters)
  ON data_request TO rodnapamet_system;
CREATE POLICY everyone_asks ON data_request FOR INSERT TO rodnapamet_app WITH CHECK (true);
CREATE POLICY system_answers ON data_request FOR ALL TO rodnapamet_system USING (true);
-- One that waits for our answer cannot get lost, whatever else our code deletes.
CREATE POLICY only_without_a_debt ON data_request AS RESTRICTIVE FOR DELETE TO rodnapamet_system
  USING (confirmed_at IS NULL OR closed_at IS NOT NULL);

CREATE POLICY visitor_asks_about_data ON outbox FOR INSERT TO rodnapamet_app
  WITH CHECK (viewer_id() IS NULL AND member_id IS NULL AND name = 'data_request.sent');
