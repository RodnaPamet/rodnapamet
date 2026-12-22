-- Events reach the outbox in the order in which they happened to one aggregate, whoever writes them.
-- Without the lock, the event of a slower transaction could appear after a later one has been
-- delivered. The number is taken after the lock, because one taken before could be out of order.
CREATE FUNCTION place_event() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(1, hashtext(NEW.aggregate_id::text));
  NEW.position := nextval('public.outbox_position_seq');
  RETURN NEW;
END
$$;
CREATE TRIGGER place_event BEFORE INSERT ON outbox FOR EACH ROW EXECUTE FUNCTION place_event();

-- An event carries ids and nothing else, so that it can never tell who somebody is.
ALTER TABLE outbox
  ADD CONSTRAINT data_holds_ids_only CHECK (
    jsonb_typeof(data) = 'object' AND NOT jsonb_path_exists(
      data,
      'strict $.* ? (@.type() != "string"
        || !(@ like_regex "^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$"))'
    )
  ),
  ADD CONSTRAINT name_says_what_changed CHECK (name ~ '^[a-z_]+\.[a-z_]+$');

-- Whoever acts is known to the database, so nobody has to repeat it, or can say something else.
GRANT EXECUTE ON FUNCTION viewer_id() TO rodnapamet_system;
ALTER TABLE outbox ALTER COLUMN "member_id" SET DEFAULT viewer_id();

CREATE INDEX "outbox_delivered_at_position_idx" ON "outbox"("delivered_at", "position");

-- One row for each consumer that still has to deal with an event. It goes when that is done.
CREATE TABLE "delivery" (
  "consumer" TEXT NOT NULL,
  "position" BIGINT NOT NULL,
  "aggregate_id" UUID NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "due_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "claim" UUID,
  "failed_at" TIMESTAMPTZ(3),
  "broken" JSONB,

  CONSTRAINT "delivery_pkey" PRIMARY KEY ("consumer", "position"),
  CONSTRAINT given_up_for_a_reason CHECK (failed_at IS NULL OR broken IS NOT NULL)
);

CREATE INDEX "delivery_consumer_aggregate_id_position_idx"
  ON "delivery"("consumer", "aggregate_id", "position");
CREATE INDEX "delivery_due_at_idx" ON "delivery"("due_at");
CREATE INDEX "delivery_position_idx" ON "delivery"("position");

-- An event stays for as long as somebody still needs it.
ALTER TABLE "delivery" ADD CONSTRAINT "delivery_position_fkey"
  FOREIGN KEY ("position") REFERENCES "outbox"("position") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Only the worker has any business here.
ALTER TABLE delivery ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE, UPDATE (attempts, due_at, claim, failed_at, broken)
  ON delivery TO rodnapamet_system;
CREATE POLICY system_delivers ON delivery FOR ALL TO rodnapamet_system
  USING (true) WITH CHECK (true);
