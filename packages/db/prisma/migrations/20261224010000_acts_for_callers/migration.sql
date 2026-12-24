-- Our team reads to what a caller has agreed, and corrects an age, only after a word about why. As for
-- opening an account that is said in the table too, so that no code can leave it out. A caller without an
-- account has no number that could stand here.
ALTER TABLE "audit_log" ADD CONSTRAINT "acts_for_callers_have_a_reason" CHECK (
  "action" NOT IN ('consents_opened', 'age_corrected') OR (
    "member_id" IS NOT NULL
    AND ("subject_id" IS NOT NULL OR "action" = 'consents_opened')
    AND "purpose" IS NOT NULL AND coalesce(length(btrim("reason")), 0) >= 10
  )
);
