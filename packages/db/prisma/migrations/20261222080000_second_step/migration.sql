CREATE TYPE "account_notice_kind" AS ENUM (
  'app_added', 'app_removed', 'codes_renewed', 'code_used', 'codes_missed'
);

CREATE TABLE "authenticator" (
  "member_id" UUID NOT NULL,
  "secret" BYTEA NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  "confirmed_at" TIMESTAMPTZ(3),
  "last_step" INTEGER,

  CONSTRAINT "authenticator_pkey" PRIMARY KEY ("member_id"),
  CONSTRAINT "authenticator_is_confirmed_with_a_code" CHECK (
    ("confirmed_at" IS NULL) = ("last_step" IS NULL)
  )
);

CREATE TABLE "recovery_code" (
  "member_id" UUID NOT NULL,
  "hash" TEXT NOT NULL,

  CONSTRAINT "recovery_code_pkey" PRIMARY KEY ("member_id", "hash"),
  CONSTRAINT "recovery_code_is_hashed" CHECK ("hash" LIKE '$%$%')
);

CREATE TABLE "half_session" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  "member_id" UUID NOT NULL,
  "tries" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "half_session_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "account_notice" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  "member_id" UUID NOT NULL,
  "kind" "account_notice_kind" NOT NULL,
  "told_at" TIMESTAMPTZ(3),

  CONSTRAINT "account_notice_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "half_session_created_at_idx" ON "half_session"("created_at");
CREATE INDEX "half_session_member_id_idx" ON "half_session"("member_id");
CREATE INDEX "account_notice_created_at_idx" ON "account_notice"("created_at");
CREATE INDEX "account_notice_member_id_idx" ON "account_notice"("member_id");

ALTER TABLE "authenticator" ADD CONSTRAINT "authenticator_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- Without the app there is no second step, and so nothing that these codes could stand in for.
ALTER TABLE "recovery_code" ADD CONSTRAINT "recovery_code_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "authenticator"("member_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "half_session" ADD CONSTRAINT "half_session_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "account_notice" ADD CONSTRAINT "account_notice_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE authenticator ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE recovery_code ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE half_session ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE account_notice ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- authenticator, recovery_code: members see that they have an app and how many codes are left, but
-- neither the secret of the app nor what stands for a code.
GRANT SELECT (member_id, confirmed_at) ON authenticator TO rodnapamet_app;
GRANT SELECT (member_id) ON recovery_code TO rodnapamet_app;
CREATE POLICY member_sees ON authenticator FOR SELECT TO rodnapamet_app
  USING (member_id = viewer_id());
CREATE POLICY member_sees ON recovery_code FOR SELECT TO rodnapamet_app
  USING (member_id = viewer_id());
GRANT SELECT, INSERT, UPDATE (secret, confirmed_at, last_step), DELETE ON authenticator
  TO rodnapamet_system;
GRANT SELECT, INSERT, DELETE ON recovery_code TO rodnapamet_system;
CREATE POLICY system_keeps ON authenticator FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY system_keeps ON recovery_code FOR ALL TO rodnapamet_system USING (true);

-- half_session, account_notice: only the system sees them.
GRANT SELECT, INSERT, UPDATE (tries), DELETE ON half_session TO rodnapamet_system;
GRANT SELECT, INSERT, UPDATE (told_at), DELETE ON account_notice TO rodnapamet_system;
CREATE POLICY system_keeps ON half_session FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY system_keeps ON account_notice FOR ALL TO rodnapamet_system USING (true);
