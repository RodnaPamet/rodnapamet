ALTER TYPE "account_notice_kind" ADD VALUE 'leaving';
ALTER TYPE "account_notice_kind" ADD VALUE 'staying';
ALTER TYPE "withdrawal_way" ADD VALUE 'leaving';

CREATE TABLE "departure" (
  "member_id" UUID NOT NULL,
  "due_at" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "departure_pkey" PRIMARY KEY ("member_id")
);

CREATE INDEX "departure_due_at_idx" ON "departure"("due_at");

ALTER TABLE "departure" ADD CONSTRAINT "departure_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE departure ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- departure: members see their own. The code that holds the member writes it, and takes it back.
GRANT SELECT ON departure TO rodnapamet_app;
CREATE POLICY member_sees ON departure FOR SELECT TO rodnapamet_app USING (member_id = viewer_id());
GRANT SELECT, INSERT, DELETE ON departure TO rodnapamet_system;
CREATE POLICY system_keeps ON departure FOR ALL TO rodnapamet_system USING (true);

-- idempotency_key: the system sees one that has expired, and all of somebody who is leaving.
CREATE POLICY system_reads_of_leaving ON idempotency_key FOR SELECT TO rodnapamet_system
  USING (EXISTS (SELECT FROM departure WHERE member_id = idempotency_key.member_id));
CREATE POLICY system_removes_of_leaving ON idempotency_key FOR DELETE TO rodnapamet_system
  USING (EXISTS (SELECT FROM departure WHERE member_id = idempotency_key.member_id));

-- member: goes without a profile, which means under 14, or because they have asked for it. Nobody else
-- can be deleted by mistake. The day is up to the code, because only it knows which day a test plays.
DROP POLICY only_without_a_profile ON member;
CREATE POLICY only_who_may_go ON member AS RESTRICTIVE FOR DELETE TO rodnapamet_system
  USING (
    NOT EXISTS (SELECT FROM profile WHERE member_id = member.id)
    OR EXISTS (SELECT FROM departure WHERE member_id = member.id)
  );

-- consent: the proof stays for five years after the consent has ended, and then goes with its
-- withdrawal. Nobody can delete one that still stands, or change any.
ALTER TABLE "consent_withdrawal" DROP CONSTRAINT "consent_withdrawal_consent_id_fkey";
ALTER TABLE "consent_withdrawal" ADD CONSTRAINT "consent_withdrawal_consent_id_fkey"
  FOREIGN KEY ("consent_id") REFERENCES "consent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "consent_withdrawal_withdrawn_at_idx" ON "consent_withdrawal"("withdrawn_at");
GRANT DELETE ON consent TO rodnapamet_system;
CREATE POLICY only_long_after_its_end ON consent AS RESTRICTIVE FOR DELETE TO rodnapamet_system
  USING (EXISTS (
    SELECT FROM consent_withdrawal
    WHERE consent_id = consent.id AND withdrawn_at < now() - interval '5 years'
  ));

-- consent_slip: goes when the last of its consents has gone. Until then the consent refuses it.
GRANT DELETE ON consent_slip TO rodnapamet_system;
