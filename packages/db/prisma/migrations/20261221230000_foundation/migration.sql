-- The three roles exist already: scripts/set-up.ts creates them, because an owner cannot.
-- Nobody has a right here unless a line below gives it.
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO rodnapamet_app, rodnapamet_system;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- Who is looking. The setting says who, never what they may do; that is up to the role and its
-- policies. No setting, or an empty one, means nobody: NULL equals no member.
CREATE FUNCTION viewer_id() RETURNS uuid
LANGUAGE sql STABLE PARALLEL SAFE
RETURN nullif(pg_catalog.current_setting('app.user_id', true), '')::uuid;
GRANT EXECUTE ON FUNCTION viewer_id() TO rodnapamet_app;

CREATE TABLE "outbox" (
  "id" UUID NOT NULL,
  "position" BIGSERIAL NOT NULL,
  "aggregate_type" TEXT NOT NULL,
  "aggregate_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "data" JSONB NOT NULL DEFAULT '{}',
  "member_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "delivered_at" TIMESTAMPTZ(3),

  CONSTRAINT "outbox_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "audit_log" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "member_id" UUID,
  "action" TEXT NOT NULL,
  "reason" TEXT,
  "subject_type" TEXT,
  "subject_id" UUID,

  CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "idempotency_key" (
  "member_id" UUID NOT NULL,
  "key" TEXT NOT NULL,
  "request_hash" TEXT NOT NULL,
  "status" INTEGER,
  "response" JSONB,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "idempotency_key_pkey" PRIMARY KEY ("member_id","key")
);

CREATE UNIQUE INDEX "outbox_position_key" ON "outbox"("position");

CREATE INDEX "audit_log_subject_type_subject_id_idx" ON "audit_log"("subject_type", "subject_id");

CREATE INDEX "audit_log_member_id_idx" ON "audit_log"("member_id");

CREATE INDEX "idempotency_key_expires_at_idx" ON "idempotency_key"("expires_at");


-- FORCE applies the policies to the owner of the tables too.
ALTER TABLE outbox ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE idempotency_key ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- outbox: members add events in their own name and cannot read any. The system delivers them.
GRANT INSERT ON outbox TO rodnapamet_app;
GRANT SELECT, INSERT, UPDATE (delivered_at), DELETE ON outbox TO rodnapamet_system;
GRANT USAGE ON SEQUENCE outbox_position_seq TO rodnapamet_app, rodnapamet_system;
CREATE POLICY member_adds ON outbox FOR INSERT TO rodnapamet_app
  WITH CHECK (member_id = viewer_id());
CREATE POLICY system_reads ON outbox FOR SELECT TO rodnapamet_system USING (true);
CREATE POLICY system_adds ON outbox FOR INSERT TO rodnapamet_system WITH CHECK (member_id IS NULL);
CREATE POLICY system_delivers ON outbox FOR UPDATE TO rodnapamet_system USING (true);
CREATE POLICY system_removes_delivered ON outbox FOR DELETE TO rodnapamet_system
  USING (delivered_at IS NOT NULL);

-- audit_log: everyone adds in their own name. No role can change or remove an entry.
GRANT INSERT ON audit_log TO rodnapamet_app;
GRANT SELECT, INSERT ON audit_log TO rodnapamet_system;
CREATE POLICY member_adds ON audit_log FOR INSERT TO rodnapamet_app
  WITH CHECK (member_id = viewer_id());
CREATE POLICY system_reads ON audit_log FOR SELECT TO rodnapamet_system USING (true);
CREATE POLICY system_adds ON audit_log FOR INSERT TO rodnapamet_system
  WITH CHECK (member_id IS NULL);

-- idempotency_key: private to the member. The system sees a key only once it has expired.
GRANT SELECT, INSERT, UPDATE (status, response) ON idempotency_key TO rodnapamet_app;
GRANT SELECT, DELETE ON idempotency_key TO rodnapamet_system;
CREATE POLICY member_owns ON idempotency_key FOR ALL TO rodnapamet_app
  USING (member_id = viewer_id()) WITH CHECK (member_id = viewer_id());
CREATE POLICY system_reads_expired ON idempotency_key FOR SELECT TO rodnapamet_system
  USING (expires_at < now());
CREATE POLICY system_removes_expired ON idempotency_key FOR DELETE TO rodnapamet_system
  USING (expires_at < now());
