-- Whoever makes the daily backup reads every row of every table, and changes none. This role exists already:
-- scripts/set-up.ts creates it. Without a policy of its own it would find a table empty, and nobody would notice
-- before the day the backup is needed. So a test asks it for a row of every table there is.
GRANT USAGE ON SCHEMA public TO rodnapamet_backup;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO rodnapamet_backup;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO rodnapamet_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO rodnapamet_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON SEQUENCES TO rodnapamet_backup;

DO $$
DECLARE
  name text;
BEGIN
  FOR name IN
    SELECT relname FROM pg_class
    WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p') AND relrowsecurity
  LOOP
    EXECUTE format('CREATE POLICY read_for_backup ON %I FOR SELECT TO rodnapamet_backup USING (true)', name);
  END LOOP;
END
$$;
