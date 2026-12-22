CREATE TYPE "recovery_check" AS ENUM ('old_contact', 'knows_account', 'seen');
CREATE TYPE "recovery_notice_kind" AS ENUM ('claimed', 'granted', 'moved', 'waits', 'ready');

CREATE TABLE "account_recovery" (
  "id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "email" TEXT,
  "phone" TEXT,
  "opened_at" TIMESTAMPTZ(3) NOT NULL,
  "opened_by" UUID NOT NULL,
  "opened_check" "recovery_check" NOT NULL,
  "objected_at" TIMESTAMPTZ(3),
  "approved_at" TIMESTAMPTZ(3),
  "approved_by" UUID,
  "approved_check" "recovery_check",
  "finished_at" TIMESTAMPTZ(3),
  "finished_by" UUID,
  "dropped_at" TIMESTAMPTZ(3),
  "dropped_by" UUID,

  CONSTRAINT "account_recovery_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "account_recovery_email_is_lower" CHECK ("email" = lower("email")),
  CONSTRAINT "account_recovery_phone_is_international" CHECK ("phone" ~ '^\+[1-9][0-9]{6,14}$'),
  CONSTRAINT "account_recovery_leads_to_one" CHECK (num_nonnulls("email", "phone") = 1),
  CONSTRAINT "account_recovery_is_approved_by_somebody"
    CHECK (num_nonnulls("approved_at", "approved_by", "approved_check") IN (0, 3)),
  CONSTRAINT "account_recovery_is_finished_by_somebody"
    CHECK (num_nonnulls("finished_at", "finished_by") IN (0, 2)),
  CONSTRAINT "account_recovery_is_dropped_by_somebody"
    CHECK (num_nonnulls("dropped_at", "dropped_by") IN (0, 2)),
  CONSTRAINT "account_recovery_ends_once" CHECK (num_nonnulls("finished_at", "dropped_at") < 2),

  -- What follows holds even if our code is wrong: nobody gives an account away alone, nobody of the
  -- team decides about their own, and the member has a week to say no.
  CONSTRAINT "account_recovery_needs_two_people" CHECK ("approved_by" <> "opened_by"),
  CONSTRAINT "account_recovery_is_not_ones_own"
    CHECK ("member_id" <> "opened_by" AND "member_id" <> "approved_by" AND "member_id" <> "finished_by"),
  CONSTRAINT "account_recovery_waits_a_week" CHECK (
    "finished_at" IS NULL OR (
      "approved_at" IS NOT NULL
      AND "finished_at" - "approved_at" >= interval '7 days'
      AND ("objected_at" IS NULL OR "objected_at" <= "approved_at")
    )
  )
);

CREATE TABLE "recovery_notice" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  "recovery_id" UUID NOT NULL,
  "kind" "recovery_notice_kind" NOT NULL,
  "email" TEXT,
  "phone" TEXT,
  "sent_at" TIMESTAMPTZ(3),

  CONSTRAINT "recovery_notice_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "recovery_notice_goes_to_one" CHECK (num_nonnulls("email", "phone") = 1)
);

CREATE INDEX "account_recovery_member_id_idx" ON "account_recovery"("member_id");
CREATE INDEX "account_recovery_opened_at_idx" ON "account_recovery"("opened_at");
CREATE INDEX "recovery_notice_created_at_idx" ON "recovery_notice"("created_at");
CREATE INDEX "recovery_notice_recovery_id_idx" ON "recovery_notice"("recovery_id");
-- Two at once could lead to two different addresses.
CREATE UNIQUE INDEX "account_recovery_one_at_a_time" ON "account_recovery"("member_id")
  WHERE "finished_at" IS NULL AND "dropped_at" IS NULL;

ALTER TABLE "account_recovery" ADD CONSTRAINT "account_recovery_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "recovery_notice" ADD CONSTRAINT "recovery_notice_recovery_id_fkey"
  FOREIGN KEY ("recovery_id") REFERENCES "account_recovery"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE account_recovery ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE recovery_notice ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- With these an account can be taken, so the part of the site that answers people does not see them at
-- all. Nothing starts approved, and who asked for what, and who opened it, stays as it was written.
GRANT SELECT, DELETE,
  INSERT (id, member_id, email, phone, opened_at, opened_by, opened_check),
  UPDATE (objected_at, approved_at, approved_by, approved_check, finished_at, finished_by, dropped_at,
    dropped_by)
  ON account_recovery TO rodnapamet_system;
CREATE POLICY system_keeps ON account_recovery FOR ALL TO rodnapamet_system USING (true);
GRANT SELECT, INSERT, UPDATE (sent_at), DELETE ON recovery_notice TO rodnapamet_system;
CREATE POLICY system_keeps ON recovery_notice FOR ALL TO rodnapamet_system USING (true);
