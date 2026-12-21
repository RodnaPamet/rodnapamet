-- How often each caller has asked lately. UNLOGGED: after a crash of the server it starts empty,
-- which costs nothing and makes every request cheaper.
CREATE UNLOGGED TABLE "rate_limit" (
  "bucket" TEXT NOT NULL,
  "used" INTEGER NOT NULL,
  "resets_at" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "rate_limit_pkey" PRIMARY KEY ("bucket")
);

CREATE INDEX "rate_limit_resets_at_idx" ON "rate_limit"("resets_at");

-- Nobody reads or changes a counter directly. The application may only count one more request, with
-- the function below, which runs with the rights of the owner.
ALTER TABLE rate_limit ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY owner_counts ON rate_limit FOR ALL TO rodnapamet_owner USING (true) WITH CHECK (true);
GRANT SELECT, DELETE ON rate_limit TO rodnapamet_system;
CREATE POLICY system_reads_expired ON rate_limit FOR SELECT TO rodnapamet_system
  USING (resets_at < now());
CREATE POLICY system_removes_expired ON rate_limit FOR DELETE TO rodnapamet_system
  USING (resets_at < now());

-- Counts one request and says how many there were since the counter last started from the beginning.
CREATE FUNCTION count_request(asked_bucket text, seconds integer)
RETURNS TABLE (requests integer, starts_again timestamptz)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  INSERT INTO public.rate_limit AS held (bucket, used, resets_at)
  VALUES (asked_bucket, 1, now() + make_interval(secs => seconds))
  ON CONFLICT (bucket) DO UPDATE SET
    used = CASE WHEN held.resets_at <= now() THEN 1 ELSE held.used + 1 END,
    resets_at = CASE WHEN held.resets_at <= now() THEN excluded.resets_at ELSE held.resets_at END
  RETURNING held.used, held.resets_at
$$;
GRANT EXECUTE ON FUNCTION count_request(text, integer) TO rodnapamet_app;

-- A request that failed gives its key back, and one that succeeded is remembered for longer.
GRANT UPDATE (expires_at), DELETE ON idempotency_key TO rodnapamet_app;
