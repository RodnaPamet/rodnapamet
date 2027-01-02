-- An admin says how much space a member has from now on. What was said before ends at that moment.
GRANT UPDATE ("until") ON extra_allowance TO rodnapamet_system;

-- Who gave it and why is said in the table too, so that no code can leave it out.
ALTER TABLE "audit_log" ADD CONSTRAINT "space_is_given_for_a_reason" CHECK (
  "action" <> 'space_given' OR (
    "member_id" IS NOT NULL AND "subject_id" IS NOT NULL
    AND "purpose" IS NOT NULL AND coalesce(length(btrim("reason")), 0) >= 10
  )
);
