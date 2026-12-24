CREATE TYPE "role" AS ENUM ('trusted', 'steward', 'moderator', 'admin');

-- Sessions that began before this did not write it down, so for them the answer is no.
ALTER TABLE "session" ADD COLUMN "both_steps" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "profile" (
  "member_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "grown_up_on" DATE,

  CONSTRAINT "profile_pkey" PRIMARY KEY ("member_id"),
  CONSTRAINT "profile_name_is_there" CHECK (length("name") BETWEEN 1 AND 100)
);

CREATE TABLE "role_grant" (
  "id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "role" "role" NOT NULL,
  "settlement" TEXT,
  "granted_at" TIMESTAMPTZ(3) NOT NULL,
  "granted_by" UUID,
  "ended_at" TIMESTAMPTZ(3),
  "ended_by" UUID,

  CONSTRAINT "role_grant_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "role_grant_steward_has_a_settlement"
    CHECK (("role" = 'steward') = ("settlement" IS NOT NULL) AND "settlement" <> ''),
  -- What follows holds even if our code is wrong: nobody gives themselves a role.
  CONSTRAINT "role_grant_is_not_ones_own" CHECK ("member_id" <> "granted_by"),
  CONSTRAINT "role_grant_ends_after_it_begins" CHECK ("ended_at" >= "granted_at"),
  CONSTRAINT "role_grant_is_ended_at_some_time" CHECK ("ended_by" IS NULL OR "ended_at" IS NOT NULL)
);

CREATE INDEX "role_grant_member_id_idx" ON "role_grant"("member_id");
CREATE UNIQUE INDEX "role_grant_once_at_a_time" ON "role_grant"("member_id", "role", "settlement")
  NULLS NOT DISTINCT WHERE "ended_at" IS NULL;

ALTER TABLE "profile" ADD CONSTRAINT "profile_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "role_grant" ADD CONSTRAINT "role_grant_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE profile ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE role_grant ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- profile: a member writes their name again whenever they like, but says only once how old they are.
GRANT SELECT, INSERT, UPDATE (name) ON profile TO rodnapamet_app;
CREATE POLICY member_keeps ON profile FOR ALL TO rodnapamet_app
  USING (member_id = viewer_id()) WITH CHECK (member_id = viewer_id());
GRANT SELECT, UPDATE (grown_up_on) ON profile TO rodnapamet_system;
CREATE POLICY system_keeps ON profile FOR ALL TO rodnapamet_system USING (true);

-- role_grant: members see their own roles. Who gave which role stays as it was written.
GRANT SELECT (id, member_id, role, settlement, granted_at, ended_at) ON role_grant TO rodnapamet_app;
CREATE POLICY member_sees ON role_grant FOR SELECT TO rodnapamet_app USING (member_id = viewer_id());
GRANT SELECT, DELETE,
  INSERT (id, member_id, role, settlement, granted_at, granted_by),
  UPDATE (ended_at, ended_by)
  ON role_grant TO rodnapamet_system;
CREATE POLICY system_keeps ON role_grant FOR ALL TO rodnapamet_system USING (true);

GRANT UPDATE (both_steps) ON session TO rodnapamet_system;

-- All that says what somebody may do. Each request asks for it together with the session, and whoever is
-- about to give power to somebody asks again, inside the transaction in which they do it.
CREATE POLICY owner_reads ON profile FOR SELECT TO rodnapamet_owner USING (true);
CREATE POLICY owner_reads ON role_grant FOR SELECT TO rodnapamet_owner USING (true);
CREATE POLICY owner_reads ON authenticator FOR SELECT TO rodnapamet_owner USING (true);
CREATE FUNCTION standing_of(asked_session uuid)
RETURNS TABLE (has_profile boolean, grown_up_on text, both_steps boolean, grants jsonb)
LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp
AS $$
  SELECT
    profile.member_id IS NOT NULL,
    profile.grown_up_on::text,
    session.both_steps,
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
GRANT EXECUTE ON FUNCTION standing_of(uuid) TO rodnapamet_system;

-- As before, and also says what the member may do.
DROP FUNCTION use_session(bytea, timestamptz);
CREATE FUNCTION use_session(asked_hash bytea, moment timestamptz)
RETURNS TABLE (session uuid, member uuid, has_profile boolean, grown_up_on text, both_steps boolean,
  grants jsonb)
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
  FROM public.session CROSS JOIN LATERAL public.standing_of(session.id) AS standing
  WHERE token_hash = asked_hash AND expires_at > moment
$$;
GRANT EXECUTE ON FUNCTION use_session(bytea, timestamptz) TO rodnapamet_app;
