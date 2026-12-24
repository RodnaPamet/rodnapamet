-- What gave somebody of our team the reason to open what we have about a member.
CREATE TYPE "OpeningPurpose" AS ENUM ('help', 'recovery', 'request', 'report', 'authority');

ALTER TABLE "audit_log" ADD COLUMN "purpose" "OpeningPurpose";
-- Said in the table too, so that no code can open an account without a word about why.
ALTER TABLE "audit_log" ADD CONSTRAINT "an_opening_has_a_reason" CHECK (
  "action" <> 'member_opened' OR (
    "member_id" IS NOT NULL AND "subject_id" IS NOT NULL
    AND "purpose" IS NOT NULL AND coalesce(length(btrim("reason")), 0) >= 10
  )
);

-- For the list that our team reads. Most entries are work of the system, which is not in it.
CREATE INDEX "audit_log_acts" ON "audit_log"("created_at", "id") WHERE "action" <> 'system.work';

CREATE INDEX "audit_log_created_at_idx" ON "audit_log"("created_at");

-- Without created_at, so that the clock of the database says when, and nobody else can.
REVOKE INSERT ON audit_log FROM rodnapamet_app, rodnapamet_system;
GRANT INSERT (id, member_id, action, purpose, reason, subject_type, subject_id) ON audit_log
  TO rodnapamet_app, rodnapamet_system;

-- Old entries go: what people did after five years, what the system noted after one.
CREATE FUNCTION is_old_audit_entry(created_at TIMESTAMPTZ, member_id UUID) RETURNS BOOLEAN
  LANGUAGE sql STABLE
  RETURN created_at < now() - CASE WHEN member_id IS NULL THEN interval '1 year' ELSE interval '5 years' END;
GRANT EXECUTE ON FUNCTION is_old_audit_entry(TIMESTAMPTZ, UUID) TO rodnapamet_system;
GRANT DELETE ON audit_log TO rodnapamet_system;
CREATE POLICY system_removes_old ON audit_log FOR DELETE TO rodnapamet_system
  USING (is_old_audit_entry(created_at, member_id));

-- Rights and policies do not hold back whoever owns the table or the database. This does.
CREATE FUNCTION keep_audit_entry() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' AND public.is_old_audit_entry(OLD.created_at, OLD.member_id) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'audit_log only grows' USING ERRCODE = 'restrict_violation';
END;
$$;
CREATE TRIGGER audit_log_only_grows BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION keep_audit_entry();
CREATE TRIGGER audit_log_is_never_emptied BEFORE TRUNCATE ON audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION keep_audit_entry();
