CREATE TYPE "suspension_ground" AS ENUM ('law', 'rules');
CREATE TYPE "suspension_cause" AS ENUM ('report', 'team');

CREATE TABLE "suspension" (
  "id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "ground" "suspension_ground" NOT NULL,
  "cause" "suspension_cause" NOT NULL,
  "explanation" TEXT NOT NULL,
  "began_at" TIMESTAMPTZ(3) NOT NULL,
  "began_by" UUID NOT NULL,
  "until" TIMESTAMPTZ(3),
  "ended_at" TIMESTAMPTZ(3),
  "ended_by" UUID,

  CONSTRAINT "suspension_pkey" PRIMARY KEY ("id"),
  -- What follows holds even if our code is wrong. A member always hears why.
  CONSTRAINT "suspension_is_explained" CHECK (length("explanation") BETWEEN 20 AND 2000),
  CONSTRAINT "suspension_is_not_ones_own" CHECK ("member_id" NOT IN ("began_by", "ended_by")),
  CONSTRAINT "suspension_ends_after_it_begins" CHECK ("until" > "began_at" AND "ended_at" >= "began_at"),
  CONSTRAINT "suspension_is_ended_by_somebody" CHECK (("ended_by" IS NULL) = ("ended_at" IS NULL))
);

CREATE INDEX "suspension_member_id_idx" ON "suspension"("member_id");

ALTER TABLE "suspension" ADD CONSTRAINT "suspension_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE suspension ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- suspension: members see why, but not who of our team decided it. What was decided stays as it was
-- written: it can only be ended.
GRANT SELECT (id, member_id, ground, cause, explanation, began_at, until, ended_at)
  ON suspension TO rodnapamet_app;
CREATE POLICY member_sees ON suspension FOR SELECT TO rodnapamet_app USING (member_id = viewer_id());
GRANT SELECT, DELETE,
  INSERT (id, member_id, ground, cause, explanation, began_at, began_by, until),
  UPDATE (ended_at, ended_by)
  ON suspension TO rodnapamet_system;
CREATE POLICY system_keeps ON suspension FOR ALL TO rodnapamet_system USING (true);
CREATE POLICY owner_reads ON suspension FOR SELECT TO rodnapamet_owner USING (true);

-- New reasons to write to a member. Each has its text in packages/core/messages.
ALTER TYPE "account_notice_kind" ADD VALUE 'suspended';
ALTER TYPE "account_notice_kind" ADD VALUE 'suspension_lifted';
ALTER TYPE "account_notice_kind" ADD VALUE 'roles_changed';

-- Both as before, and also say whether the member is suspended at that moment. No server runs yet that
-- would miss the old ones.
DROP FUNCTION use_session(bytea, timestamptz);
DROP FUNCTION standing_of(uuid);
CREATE FUNCTION standing_of(asked_session uuid, moment timestamptz)
RETURNS TABLE (has_profile boolean, grown_up_on text, both_steps boolean, suspended boolean, grants jsonb)
LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp
AS $$
  SELECT
    profile.member_id IS NOT NULL,
    profile.grown_up_on::text,
    session.both_steps,
    EXISTS (
      SELECT FROM public.suspension
      WHERE suspension.member_id = session.member_id AND ended_at IS NULL
        AND (until IS NULL OR until > moment)
    ),
    (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'role', role,
        'settlement', settlement,
        'hadApp', coalesce(app.confirmed_at <= granted_at, false)
      )), '[]')
      FROM public.role_grant WHERE role_grant.member_id = session.member_id AND ended_at IS NULL
    )
  FROM public.session
    LEFT JOIN public.profile USING (member_id)
    LEFT JOIN public.authenticator AS app USING (member_id)
  WHERE session.id = asked_session
$$;
GRANT EXECUTE ON FUNCTION standing_of(uuid, timestamptz) TO rodnapamet_system;

CREATE FUNCTION use_session(asked_hash bytea, moment timestamptz)
RETURNS TABLE (session uuid, member uuid, has_profile boolean, grown_up_on text, both_steps boolean,
  suspended boolean, grants jsonb)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  WITH prolonged AS (
    UPDATE public.session SET
      last_used_at = moment,
      expires_at = least(moment + make_interval(secs => idle_seconds), ends_at)
    WHERE token_hash = asked_hash AND expires_at > moment
      AND last_used_at < moment - interval '1 hour'
  )
  SELECT session.id, session.member_id, standing.*
  FROM public.session CROSS JOIN LATERAL public.standing_of(session.id, moment) AS standing
  WHERE token_hash = asked_hash AND expires_at > moment
$$;
GRANT EXECUTE ON FUNCTION use_session(bytea, timestamptz) TO rodnapamet_app;
