CREATE TYPE "session_kind" AS ENUM ('web', 'app');
CREATE TYPE "proof_purpose" AS ENUM ('new_account', 'new_password');

CREATE TABLE "member" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "email" TEXT,
  "language" "language" NOT NULL,

  CONSTRAINT "member_pkey" PRIMARY KEY ("id"),
  -- Two ways to write one address would be two accounts.
  CONSTRAINT "member_email_is_lower" CHECK ("email" = lower("email"))
);

CREATE TABLE "password" (
  "member_id" UUID NOT NULL,
  "hash" TEXT NOT NULL,
  "changed_at" TIMESTAMPTZ(3) NOT NULL,
  "told_at" TIMESTAMPTZ(3),

  CONSTRAINT "password_pkey" PRIMARY KEY ("member_id"),
  -- Whatever goes wrong in the code, a password itself never stands here.
  CONSTRAINT "password_is_hashed" CHECK ("hash" LIKE '$%$%')
);

CREATE TABLE "session" (
  "id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "token_hash" BYTEA NOT NULL,
  "kind" "session_kind" NOT NULL,
  "device" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  "last_used_at" TIMESTAMPTZ(3) NOT NULL,
  "idle_seconds" INTEGER NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "ends_at" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "session_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "session_token_is_hashed" CHECK (length("token_hash") = 32)
);

CREATE TABLE "address_proof" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "purpose" "proof_purpose" NOT NULL,
  "email" TEXT NOT NULL,
  "password_hash" TEXT,
  "language" "language" NOT NULL,
  "answered_at" TIMESTAMPTZ(3),

  CONSTRAINT "address_proof_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "address_proof_email_is_lower" CHECK ("email" = lower("email")),
  CONSTRAINT "address_proof_has_what_it_needs" CHECK (
    ("purpose" = 'new_account') = ("password_hash" IS NOT NULL)
  ),
  CONSTRAINT "address_proof_password_is_hashed" CHECK ("password_hash" LIKE '$%$%')
);

CREATE UNIQUE INDEX "member_email_key" ON "member"("email");
CREATE UNIQUE INDEX "session_token_hash_key" ON "session"("token_hash");
CREATE INDEX "session_member_id_last_used_at_idx" ON "session"("member_id", "last_used_at");
CREATE INDEX "session_expires_at_idx" ON "session"("expires_at");
CREATE INDEX "address_proof_created_at_idx" ON "address_proof"("created_at");
CREATE INDEX "address_proof_email_answered_at_idx" ON "address_proof"("email", "answered_at");

ALTER TABLE "password" ADD CONSTRAINT "password_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "session" ADD CONSTRAINT "session_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE member ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE password ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE session ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE address_proof ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- member, password: the part of the site that answers people does not see these at all. Signing in is
-- work of the system.
GRANT SELECT, INSERT ON member TO rodnapamet_system;
GRANT SELECT, INSERT, UPDATE (hash, changed_at, told_at) ON password TO rodnapamet_system;
CREATE POLICY system_signs_in ON member FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY system_signs_in ON password FOR ALL TO rodnapamet_system USING (true);

-- session: members see and end their own, without what stands for the token. The system begins them.
GRANT SELECT (id, member_id, kind, device, created_at, last_used_at, expires_at), DELETE
  ON session TO rodnapamet_app;
GRANT SELECT, INSERT, DELETE ON session TO rodnapamet_system;
CREATE POLICY member_sees ON session FOR SELECT TO rodnapamet_app USING (member_id = viewer_id());
CREATE POLICY member_ends ON session FOR DELETE TO rodnapamet_app USING (member_id = viewer_id());
CREATE POLICY system_signs_in ON session FOR ALL TO rodnapamet_system USING (true);

-- Whose session it is, for whoever knows the token. Each request asks this before it is known who is
-- looking, so it runs with the rights of the owner. It also makes the session last longer, at most
-- once an hour, because writing with every request would cost more than it is worth.
CREATE POLICY owner_uses ON session FOR ALL TO rodnapamet_owner USING (true) WITH CHECK (true);
CREATE FUNCTION use_session(asked_hash bytea, moment timestamptz)
RETURNS TABLE (session uuid, member uuid)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  WITH prolonged AS (
    UPDATE public.session SET
      last_used_at = moment,
      expires_at = least(moment + make_interval(secs => idle_seconds), ends_at)
    WHERE token_hash = asked_hash AND expires_at > moment
      AND last_used_at < moment - interval '1 hour'
  )
  SELECT id, member_id FROM public.session WHERE token_hash = asked_hash AND expires_at > moment
$$;
GRANT EXECUTE ON FUNCTION use_session(bytea, timestamptz) TO rodnapamet_app;

-- address_proof: anybody may say that an address is theirs. Only the system can read it again.
GRANT INSERT (id, created_at, purpose, email, password_hash, language)
  ON address_proof TO rodnapamet_app;
GRANT SELECT, UPDATE (answered_at), DELETE ON address_proof TO rodnapamet_system;
CREATE POLICY everyone_adds ON address_proof FOR INSERT TO rodnapamet_app
  WITH CHECK (answered_at IS NULL);
CREATE POLICY system_answers ON address_proof FOR ALL TO rodnapamet_system USING (true);

-- The second event that a visitor can cause.
CREATE POLICY visitor_names_address ON outbox FOR INSERT TO rodnapamet_app
  WITH CHECK (viewer_id() IS NULL AND member_id IS NULL AND name = 'address_proof.asked');
