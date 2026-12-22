CREATE TYPE "identity_provider" AS ENUM ('google', 'apple');

CREATE TABLE "outside_identity" (
  "provider" "identity_provider" NOT NULL,
  "subject" TEXT NOT NULL,
  "member_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "outside_identity_pkey" PRIMARY KEY ("provider", "subject")
);

CREATE TABLE "identity_code" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  "provider" "identity_provider" NOT NULL,
  "subject" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "language" "language" NOT NULL,
  "sent_at" TIMESTAMPTZ(3),
  "tries" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "identity_code_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "identity_code_email_is_lower" CHECK ("email" = lower("email"))
);

CREATE INDEX "outside_identity_member_id_idx" ON "outside_identity"("member_id");
CREATE INDEX "identity_code_created_at_idx" ON "identity_code"("created_at");
CREATE INDEX "identity_code_email_idx" ON "identity_code"("email");

ALTER TABLE "outside_identity" ADD CONSTRAINT "outside_identity_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE outside_identity ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE identity_code ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- outside_identity: whoever comes with this profile is that member. An address or a telephone may be
-- claimed by anybody, because it is proved later. This is written only after the proof, so the part of
-- the site that answers people has nothing to do with it, and nobody can change it.
GRANT SELECT, INSERT ON outside_identity TO rodnapamet_system;
CREATE POLICY system_signs_in ON outside_identity FOR ALL TO rodnapamet_system USING (true);

-- identity_code: the profile is proved already, and only the address in it is not.
GRANT SELECT, INSERT, UPDATE (sent_at, tries), DELETE ON identity_code TO rodnapamet_system;
CREATE POLICY system_signs_in ON identity_code FOR ALL TO rodnapamet_system USING (true);
