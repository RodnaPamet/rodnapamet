ALTER TABLE "member"
  ADD COLUMN "phone" TEXT,
  -- Two ways to write one number would be two accounts.
  ADD CONSTRAINT "member_phone_is_international" CHECK ("phone" ~ '^\+[1-9][0-9]{6,14}$'),
  -- Nobody could ever sign in to it again.
  ADD CONSTRAINT "member_can_be_reached" CHECK ("email" IS NOT NULL OR "phone" IS NOT NULL);
CREATE UNIQUE INDEX "member_phone_key" ON "member"("phone");

CREATE TABLE "phone_code" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "phone" TEXT NOT NULL,
  "language" "language" NOT NULL,
  "sent_at" TIMESTAMPTZ(3),
  "tries" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "phone_code_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "phone_code_phone_is_international" CHECK ("phone" ~ '^\+[1-9][0-9]{6,14}$')
);
CREATE INDEX "phone_code_created_at_idx" ON "phone_code"("created_at");
CREATE INDEX "phone_code_phone_idx" ON "phone_code"("phone");

ALTER TABLE phone_code ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- phone_code: anybody may say that a telephone is theirs. Only the system can read it again, and it
-- counts the tries. What the code is stands nowhere.
GRANT INSERT (id, created_at, phone, language, tries) ON phone_code TO rodnapamet_app;
GRANT SELECT, UPDATE (sent_at, tries), DELETE ON phone_code TO rodnapamet_system;
CREATE POLICY everyone_adds ON phone_code FOR INSERT TO rodnapamet_app
  WITH CHECK (sent_at IS NULL AND tries = 0);
CREATE POLICY system_signs_in ON phone_code FOR ALL TO rodnapamet_system USING (true);

-- The third event that a visitor can cause.
CREATE POLICY visitor_names_phone ON outbox FOR INSERT TO rodnapamet_app
  WITH CHECK (viewer_id() IS NULL AND member_id IS NULL AND name = 'phone_code.asked');
