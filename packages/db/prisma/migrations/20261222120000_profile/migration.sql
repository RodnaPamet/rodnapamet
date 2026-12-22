CREATE TYPE "allowance_kind" AS ENUM ('trees', 'gigabytes');

CREATE TABLE "extra_allowance" (
  "id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "kind" "allowance_kind" NOT NULL,
  "amount" INTEGER NOT NULL,
  "granted_at" TIMESTAMPTZ(3) NOT NULL,
  "until" TIMESTAMPTZ(3),

  CONSTRAINT "extra_allowance_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "extra_allowance_is_something" CHECK ("amount" > 0)
);

CREATE INDEX "extra_allowance_member_id_idx" ON "extra_allowance"("member_id");

ALTER TABLE "extra_allowance" ADD CONSTRAINT "extra_allowance_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE extra_allowance ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- extra_allowance: members see what they have. Only our own code gives it.
GRANT SELECT ON extra_allowance TO rodnapamet_app;
CREATE POLICY member_sees ON extra_allowance FOR SELECT TO rodnapamet_app
  USING (member_id = viewer_id());
GRANT SELECT, INSERT ON extra_allowance TO rodnapamet_system;
CREATE POLICY system_keeps ON extra_allowance FOR ALL TO rodnapamet_system USING (true);

-- profile: filling it in decides whether somebody may stay at all, so the code that can hold the member
-- does it.
REVOKE INSERT ON profile FROM rodnapamet_app;
GRANT INSERT, UPDATE (name) ON profile TO rodnapamet_system;

-- member: whoever turns out to be under 14 goes at once. Nobody else can be deleted by mistake, because
-- only an account without a profile can go. Step 3.6 lets members delete theirs.
GRANT DELETE ON member TO rodnapamet_system;
CREATE POLICY only_without_a_profile ON member AS RESTRICTIVE FOR DELETE TO rodnapamet_system
  USING (NOT EXISTS (SELECT FROM profile WHERE member_id = member.id));
