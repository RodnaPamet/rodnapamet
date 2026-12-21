-- Run once per server by an administrator, before the first migration. Safe to run again.
-- Passwords are not set here: this file is public.
--
--   rodnapamet_owner   owns the tables and runs migrations
--   rodnapamet_app     answers people's requests
--   rodnapamet_system  the worker and sign-in, over its own connection
DO $$
DECLARE
  name text;
BEGIN
  FOREACH name IN ARRAY ARRAY['rodnapamet_owner', 'rodnapamet_app', 'rodnapamet_system'] LOOP
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = name) THEN
      EXECUTE format('CREATE ROLE %I', name);
    END IF;
    EXECUTE format(
      'ALTER ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', name
    );
  END LOOP;
END
$$;
