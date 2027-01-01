-- Anybody tells us that something is wrong with an item in the archive. ADR 0060.

-- What the contributor is told when this hides their item.
ALTER TYPE "account_notice_kind" ADD VALUE 'item_reported';

CREATE TYPE "report_kind" AS ENUM ('alive', 'privacy', 'rights', 'mistake', 'unlawful', 'other');

CREATE TABLE "report" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  "item_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "kind" "report_kind" NOT NULL,
  "explanation" TEXT NOT NULL,
  "name" TEXT,
  "email" TEXT,
  "language" "language" NOT NULL,
  "hid_at" TIMESTAMPTZ(3),
  "acknowledged_at" TIMESTAMPTZ(3),
  "handed_over_at" TIMESTAMPTZ(3),

  CONSTRAINT "report_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "report_is_explained" CHECK (char_length("explanation") BETWEEN 10 AND 2000),
  CONSTRAINT "report_email_is_lower" CHECK ("email" = lower("email")),
  CONSTRAINT "report_hides_only_the_living" CHECK ("hid_at" IS NULL OR "kind" = 'alive')
);
ALTER TABLE "report" ADD CONSTRAINT "report_item_id_member_id_fkey"
  FOREIGN KEY ("item_id", "member_id") REFERENCES "archive_item"("id", "member_id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "report_item_id_created_at_idx" ON "report"("item_id", "created_at");
CREATE INDEX "report_member_id_idx" ON "report"("member_id");
CREATE INDEX "report_email_created_at_idx" ON "report"("email", "created_at");

ALTER TABLE report ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- Nobody reads a report with their own rights, not even its contributor: it can name who has sent it. What was
-- written stays as it was. Name and address go when their owner leaves.
GRANT SELECT, INSERT, DELETE, UPDATE (name, email, acknowledged_at, handed_over_at) ON report TO rodnapamet_system;
CREATE POLICY system_keeps ON report FOR ALL TO rodnapamet_system USING (true);
