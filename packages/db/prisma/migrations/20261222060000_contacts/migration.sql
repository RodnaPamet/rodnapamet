CREATE TYPE "contact_kind" AS ENUM ('email', 'phone');

CREATE TABLE "contact_code" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  "member_id" UUID NOT NULL,
  "email" TEXT,
  "phone" TEXT,
  "sent_at" TIMESTAMPTZ(3),
  "tries" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "contact_code_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "contact_code_email_is_lower" CHECK ("email" = lower("email")),
  CONSTRAINT "contact_code_phone_is_international" CHECK ("phone" ~ '^\+[1-9][0-9]{6,14}$'),
  CONSTRAINT "contact_code_is_about_one" CHECK (num_nonnulls("email", "phone") = 1)
);

CREATE TABLE "former_contact" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  "member_id" UUID NOT NULL,
  "email" TEXT,
  "phone" TEXT,
  "changed" "contact_kind" NOT NULL,
  "until" TIMESTAMPTZ(3) NOT NULL,
  "written_at" TIMESTAMPTZ(3),
  "texted_at" TIMESTAMPTZ(3),

  CONSTRAINT "former_contact_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "former_contact_email_is_lower" CHECK ("email" = lower("email")),
  CONSTRAINT "former_contact_phone_is_international" CHECK ("phone" ~ '^\+[1-9][0-9]{6,14}$'),
  CONSTRAINT "former_contact_reaches_somebody" CHECK (num_nonnulls("email", "phone") > 0)
);

CREATE INDEX "contact_code_created_at_idx" ON "contact_code"("created_at");
CREATE INDEX "contact_code_member_id_idx" ON "contact_code"("member_id");
CREATE INDEX "former_contact_until_idx" ON "former_contact"("until");
CREATE INDEX "former_contact_member_id_idx" ON "former_contact"("member_id");
CREATE INDEX "former_contact_email_idx" ON "former_contact"("email");
CREATE INDEX "former_contact_phone_idx" ON "former_contact"("phone");

ALTER TABLE "contact_code" ADD CONSTRAINT "contact_code_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "former_contact" ADD CONSTRAINT "former_contact_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE contact_code ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE former_contact ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- member, password: members see with what they sign in, and whether they have a password. What
-- changes it is still work of the system.
GRANT SELECT (id, email, phone) ON member TO rodnapamet_app;
GRANT SELECT (member_id) ON password TO rodnapamet_app;
CREATE POLICY member_sees ON member FOR SELECT TO rodnapamet_app USING (id = viewer_id());
CREATE POLICY member_sees ON password FOR SELECT TO rodnapamet_app USING (member_id = viewer_id());
GRANT UPDATE (email, phone) ON member TO rodnapamet_system;
GRANT DELETE ON password TO rodnapamet_system;
-- When an account goes back to whom it was taken from, so does the way in that was added meanwhile.
GRANT DELETE ON outside_identity TO rodnapamet_system;

-- contact_code: members say that an address or a telephone is theirs too. Only the system reads it.
GRANT INSERT (id, created_at, member_id, email, phone, tries) ON contact_code TO rodnapamet_app;
GRANT SELECT, UPDATE (sent_at, tries), DELETE ON contact_code TO rodnapamet_system;
CREATE POLICY member_adds ON contact_code FOR INSERT TO rodnapamet_app
  WITH CHECK (member_id = viewer_id() AND sent_at IS NULL AND tries = 0);
CREATE POLICY system_checks ON contact_code FOR ALL TO rodnapamet_system USING (true);

-- former_contact: with this an account can be taken, so the part of the site that answers people does
-- not see it at all.
GRANT SELECT, INSERT, UPDATE (written_at, texted_at), DELETE ON former_contact TO rodnapamet_system;
CREATE POLICY system_keeps ON former_contact FOR ALL TO rodnapamet_system USING (true);
