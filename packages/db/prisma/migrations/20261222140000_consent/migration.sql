CREATE TYPE "consent_purpose" AS ENUM ('findable', 'recording', 'photo', 'news', 'analytics');
CREATE TYPE "consent_way" AS ENUM ('tap', 'spoken', 'signed');
CREATE TYPE "withdrawal_way" AS ENUM ('account', 'code', 'telephone');

CREATE TABLE "consent_slip" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  "code_hash" BYTEA NOT NULL,
  "language" "language" NOT NULL,
  "phone" TEXT,

  CONSTRAINT "consent_slip_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "consent_slip_code_is_hashed" CHECK (length("code_hash") = 32)
);

CREATE TABLE "consent" (
  "id" UUID NOT NULL,
  "member_id" UUID,
  "slip_id" UUID,
  "purpose" "consent_purpose" NOT NULL,
  "thing_id" UUID,
  "text_version" INTEGER NOT NULL,
  "language" "language" NOT NULL,
  "way" "consent_way" NOT NULL,
  "given_at" TIMESTAMPTZ(3) NOT NULL,
  "taken_by" UUID,

  CONSTRAINT "consent_pkey" PRIMARY KEY ("id"),
  -- Somebody can always take it back: with an account, or with the code on a slip.
  CONSTRAINT "consent_is_of_somebody" CHECK (num_nonnulls("member_id", "slip_id") = 1),
  CONSTRAINT "consent_is_about_a_thing"
    CHECK (("purpose" IN ('recording', 'photo')) = ("thing_id" IS NOT NULL)),
  CONSTRAINT "consent_has_a_text" CHECK ("text_version" > 0),
  -- Whoever taps does it alone. What is spoken or signed, somebody else has heard or seen.
  CONSTRAINT "consent_is_taken_by_somebody" CHECK (("way" = 'tap') = ("taken_by" IS NULL)),
  CONSTRAINT "consent_is_not_taken_from_oneself" CHECK ("member_id" <> "taken_by")
);

CREATE TABLE "consent_withdrawal" (
  "consent_id" UUID NOT NULL,
  "withdrawn_at" TIMESTAMPTZ(3) NOT NULL,
  "way" "withdrawal_way" NOT NULL,
  "taken_by" UUID,

  CONSTRAINT "consent_withdrawal_pkey" PRIMARY KEY ("consent_id"),
  CONSTRAINT "consent_withdrawal_is_heard_by_somebody"
    CHECK (("way" = 'telephone') = ("taken_by" IS NOT NULL))
);

CREATE TABLE "news_reader" (
  "consent_id" UUID NOT NULL,
  "email" TEXT,

  CONSTRAINT "news_reader_pkey" PRIMARY KEY ("consent_id"),
  CONSTRAINT "news_reader_email_is_lower" CHECK ("email" = lower("email"))
);

CREATE UNIQUE INDEX "consent_slip_code_hash_key" ON "consent_slip"("code_hash");
CREATE INDEX "consent_member_id_given_at_idx" ON "consent"("member_id", "given_at");
CREATE INDEX "consent_slip_id_idx" ON "consent"("slip_id");
CREATE INDEX "news_reader_email_idx" ON "news_reader"("email");

ALTER TABLE "consent" ADD CONSTRAINT "consent_slip_id_fkey"
  FOREIGN KEY ("slip_id") REFERENCES "consent_slip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "consent_withdrawal" ADD CONSTRAINT "consent_withdrawal_consent_id_fkey"
  FOREIGN KEY ("consent_id") REFERENCES "consent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "news_reader" ADD CONSTRAINT "news_reader_consent_id_fkey"
  FOREIGN KEY ("consent_id") REFERENCES "consent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE consent_slip ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE consent ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE consent_withdrawal ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE news_reader ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- consent and consent_withdrawal are the proof that we may do what we do. Nobody has the right to change
-- or delete a row, so what stands there is what happened. Members see their own.
GRANT SELECT ON consent, consent_withdrawal TO rodnapamet_app;
CREATE POLICY member_sees ON consent FOR SELECT TO rodnapamet_app USING (member_id = viewer_id());
CREATE POLICY member_sees ON consent_withdrawal FOR SELECT TO rodnapamet_app
  USING (EXISTS (SELECT FROM consent WHERE id = consent_id AND member_id = viewer_id()));
GRANT SELECT, INSERT ON consent, consent_withdrawal TO rodnapamet_system;
CREATE POLICY system_writes ON consent FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY system_writes ON consent_withdrawal FOR ALL TO rodnapamet_system USING (true);

-- consent_slip: only the system looks for the slip of a code. It forgets the telephone soon.
GRANT SELECT, INSERT, UPDATE (phone) ON consent_slip TO rodnapamet_system;
CREATE POLICY system_writes ON consent_slip FOR ALL TO rodnapamet_system USING (true);

-- news_reader: goes as soon as the consent is taken back.
GRANT SELECT, INSERT, DELETE ON news_reader TO rodnapamet_system;
CREATE POLICY system_keeps ON news_reader FOR ALL TO rodnapamet_system USING (true);
