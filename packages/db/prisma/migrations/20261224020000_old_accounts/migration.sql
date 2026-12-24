CREATE TABLE "old_account" (
  "id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "name" TEXT,

  CONSTRAINT "old_account_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "old_account_name_fits" CHECK (char_length("name") BETWEEN 1 AND 100)
);

CREATE INDEX "old_account_member_id_idx" ON "old_account"("member_id");

ALTER TABLE "old_account" ADD CONSTRAINT "old_account_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE old_account ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- old_account: members see that they were on the old site. Only the import adds one, and the name goes
-- when its owner has told us theirs.
GRANT SELECT ON old_account TO rodnapamet_app;
CREATE POLICY member_sees ON old_account FOR SELECT TO rodnapamet_app USING (member_id = viewer_id());
GRANT SELECT, INSERT, UPDATE (name) ON old_account TO rodnapamet_system;
CREATE POLICY system_keeps ON old_account FOR ALL TO rodnapamet_system USING (true);
