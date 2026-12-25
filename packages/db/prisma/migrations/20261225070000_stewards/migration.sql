-- Step 4.6: members apply to be the steward of a settlement. ADR 0033.

CREATE TYPE "application_state" AS ENUM ('waiting', 'accepted', 'declined');

CREATE TABLE "steward_application" (
  "id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "settlement" TEXT NOT NULL,
  "why" TEXT NOT NULL,
  "shown_as" TEXT,
  "sent_at" TIMESTAMPTZ(3) NOT NULL,
  "state" "application_state" NOT NULL DEFAULT 'waiting',
  "decided_at" TIMESTAMPTZ(3),
  "decided_by" UUID,
  "reason" TEXT,

  CONSTRAINT "steward_application_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "steward_application_says_why" CHECK (length("why") BETWEEN 20 AND 500),
  -- After the decision the name is in one place only: beside the role, if there is one.
  CONSTRAINT "steward_application_names_while_it_waits" CHECK (
    "shown_as" IS NULL OR ("state" = 'waiting' AND length("shown_as") BETWEEN 2 AND 100)
  ),
  CONSTRAINT "steward_application_is_decided_by_somebody" CHECK (
    ("state" = 'waiting') = ("decided_at" IS NULL) AND ("decided_at" IS NULL) = ("decided_by" IS NULL)
  ),
  CONSTRAINT "steward_application_is_not_decided_by_oneself" CHECK ("member_id" <> "decided_by"),
  CONSTRAINT "steward_application_is_declined_with_a_reason" CHECK (
    ("state" = 'declined') = ("reason" IS NOT NULL)
  )
);

CREATE INDEX "steward_application_member_id_sent_at_idx" ON "steward_application"("member_id", "sent_at");
CREATE INDEX "steward_application_settlement_idx" ON "steward_application"("settlement");
-- Those that somebody still has to read, the oldest first.
CREATE INDEX "steward_application_waiting" ON "steward_application"("sent_at", "id") WHERE "state" = 'waiting';
CREATE UNIQUE INDEX "steward_application_once_at_a_time" ON "steward_application"("member_id", "settlement")
  WHERE "state" = 'waiting';

ALTER TABLE "steward_application" ADD CONSTRAINT "steward_application_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "steward_application" ADD CONSTRAINT "steward_application_settlement_fkey"
  FOREIGN KEY ("settlement") REFERENCES "settlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE steward_application ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- steward_application: members write their own and see what became of it, but not who decided.
GRANT SELECT (id, member_id, settlement, why, shown_as, sent_at, state, decided_at, reason),
  INSERT (id, member_id, settlement, why, shown_as, sent_at, state)
  ON steward_application TO rodnapamet_app;
CREATE POLICY member_sees ON steward_application FOR SELECT TO rodnapamet_app
  USING (member_id = viewer_id());
CREATE POLICY member_applies ON steward_application FOR INSERT TO rodnapamet_app
  WITH CHECK (member_id = viewer_id() AND state = 'waiting');

GRANT SELECT, DELETE, UPDATE (state, shown_as, decided_at, decided_by, reason)
  ON steward_application TO rodnapamet_system;
CREATE POLICY system_keeps ON steward_application FOR ALL TO rodnapamet_system USING (true);

-- The name that a steward wants to have on the page of the settlement. It goes when the role ends.
ALTER TABLE "role_grant" ADD COLUMN "shown_as" TEXT;
ALTER TABLE "role_grant" ADD CONSTRAINT "role_grant_names_a_present_steward" CHECK (
  "shown_as" IS NULL
    OR ("role" = 'steward' AND "ended_at" IS NULL AND length("shown_as") BETWEEN 2 AND 100)
);
GRANT SELECT (shown_as) ON role_grant TO rodnapamet_app;
GRANT INSERT (shown_as), UPDATE (shown_as) ON role_grant TO rodnapamet_system;

-- Who looks after a settlement, as its page says it to everybody: one row for each steward, with the
-- name they chose or without one. Whoever may not act now, or is leaving us, is not there.
CREATE POLICY owner_reads ON departure FOR SELECT TO rodnapamet_owner USING (true);

CREATE FUNCTION stewards_of(asked_settlement text, moment timestamptz)
RETURNS TABLE (shown_as text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT role_grant.shown_as
  FROM public.role_grant JOIN public.profile USING (member_id)
  WHERE role = 'steward' AND settlement = asked_settlement AND ended_at IS NULL
    AND (profile.grown_up_on IS NULL OR profile.grown_up_on <= (moment AT TIME ZONE 'Europe/Sofia')::date)
    AND NOT EXISTS (SELECT FROM public.departure WHERE departure.member_id = role_grant.member_id)
    AND NOT EXISTS (
      SELECT FROM public.suspension
      WHERE suspension.member_id = role_grant.member_id AND suspension.ended_at IS NULL
        AND (until IS NULL OR until > moment)
    )
  ORDER BY granted_at, id
$$;
GRANT EXECUTE ON FUNCTION stewards_of(text, timestamptz) TO rodnapamet_app;
