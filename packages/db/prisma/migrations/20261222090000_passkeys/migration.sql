ALTER TYPE "account_notice_kind" ADD VALUE 'passkey_added';
ALTER TYPE "account_notice_kind" ADD VALUE 'passkey_removed';

CREATE TABLE "passkey" (
  "id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "credential" TEXT NOT NULL,
  "public_key" BYTEA NOT NULL,
  "counter" BIGINT NOT NULL DEFAULT 0,
  "asked_at" TIMESTAMPTZ(3) NOT NULL,
  "device" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  "used_at" TIMESTAMPTZ(3),

  CONSTRAINT "passkey_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "passkey_credential_has_a_length" CHECK (length("credential") BETWEEN 22 AND 1364),
  CONSTRAINT "passkey_counter_does_not_go_below_zero" CHECK ("counter" >= 0)
);

-- One device names it, so two members with the same name would be a trick.
CREATE UNIQUE INDEX "passkey_credential_key" ON "passkey"("credential");
CREATE INDEX "passkey_member_id_idx" ON "passkey"("member_id");

ALTER TABLE "passkey" ADD CONSTRAINT "passkey_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE passkey ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- Members see which passkeys they have, but not what signing in is checked with. Only the system adds,
-- uses and removes them.
GRANT SELECT (id, member_id, device, created_at, used_at) ON passkey TO rodnapamet_app;
CREATE POLICY member_sees ON passkey FOR SELECT TO rodnapamet_app
  USING (member_id = viewer_id());
GRANT SELECT, INSERT, UPDATE (counter, asked_at, used_at), DELETE ON passkey TO rodnapamet_system;
CREATE POLICY system_keeps ON passkey FOR ALL TO rodnapamet_system USING (true);
