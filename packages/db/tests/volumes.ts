import type pg from 'pg';

/**
 * How full each table is when the site is as large as it is planned to become: 100,000 accounts, of
 * whom 1,000 are online at once (section 4 of the roadmap). Speed is measured on these tables, so a
 * new table needs an entry here before its tests can pass.
 */
interface Volume {
  readonly rows: number;
  readonly why: string;
  /** Adds the rows. $1 is their number; member(n) and new_id(n) make ids that fit together. */
  readonly sql: string;
}

/** In an order in which every row finds the rows that it points to. */
export const VOLUMES: Readonly<Record<string, Volume>> = {
  audit_log: {
    rows: 2_000_000,
    why: 'Each member does twenty things in a year that are written down.',
    sql: `INSERT INTO audit_log (id, created_at, member_id, action, subject_type, subject_id)
      SELECT pg_temp.new_id(n), now() - interval '1 year' * (1 - n / $1::float),
        pg_temp.member(n), 'item.added', 'item', pg_temp.new_id(n)
      FROM generate_series(1, $1::integer) AS n`,
  },
  outbox: {
    rows: 200_000,
    why: 'Events stay for a week, and each member causes two of them in that time.',
    sql: `INSERT INTO outbox (id, aggregate_type, aggregate_id, name, member_id, created_at, delivered_at)
      SELECT pg_temp.new_id(n), 'item', pg_temp.new_id(n), 'item.added', pg_temp.member(n), at, at
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT now() - interval '1 week' * (1 - n / $1::float) AS at) AS moment`,
  },
  delivery: {
    rows: 2000,
    why: 'What piles up while a consumer stands still for two hours.',
    sql: `INSERT INTO delivery (consumer, position, aggregate_id)
      SELECT 'letters', position, aggregate_id FROM outbox ORDER BY position DESC LIMIT $1`,
  },
  idempotency_key: {
    rows: 100_000,
    why: 'What members sent on the last day, with the answers.',
    sql: `INSERT INTO idempotency_key (member_id, key, request_hash, status, response, expires_at)
      SELECT pg_temp.member(n), pg_temp.new_id(n), md5(n::text), 201,
        jsonb_build_object('id', pg_temp.new_id(n)), now() + interval '1 day' * n / $1
      FROM generate_series(1, $1::integer) AS n`,
  },
  contact_message: {
    rows: 6000,
    why: 'A month in which the form is used as often as it allows: 200 times a day.',
    sql: `INSERT INTO contact_message (id, created_at, name, email, text, language, handed_over_at,
        acknowledged_at)
      SELECT pg_temp.new_id(n), at, 'Name ' || n, 'name' || n || '@example.org',
        repeat('A sentence. ', 30), 'bg', at, at
      FROM generate_series(1, $1::integer) AS n,
        LATERAL (SELECT now() - interval '30 days' * (1 - n / $1::float) AS at) AS moment`,
  },
  rate_limit: {
    rows: 10_000,
    why: 'Every caller of the last hour: ten times as many as are online at once.',
    sql: `INSERT INTO rate_limit (bucket, used, resets_at)
      SELECT md5(n::text), 1 + n % 30, now() + interval '1 hour' * n / $1
      FROM generate_series(1, $1::integer) AS n`,
  },
};

const IDS = `
  -- 100,000 members, always the same ones.
  CREATE FUNCTION pg_temp.member(n bigint) RETURNS uuid LANGUAGE sql IMMUTABLE
    RETURN md5('member ' || n % 100000)::uuid;
  -- Begins with the time, as the ids of the site do, because that decides where an index grows.
  CREATE FUNCTION pg_temp.new_id(n bigint) RETURNS uuid LANGUAGE sql IMMUTABLE
    RETURN (lpad(to_hex(1766361600000 + n * 1000), 12, '0') || '7' || substr(md5(n::text), 1, 3)
      || '8' || substr(md5(n::text), 4, 15))::uuid;
`;

/** Fills an empty database, or a share of it, for example 0.001 of every table. */
export async function fill(admin: pg.Client, share = 1): Promise<void> {
  await admin.query(IDS);
  // It puts events in order one at a time, which takes minutes. Here they are in order already.
  await admin.query('ALTER TABLE outbox DISABLE TRIGGER place_event');
  for (const { rows, sql } of Object.values(VOLUMES)) {
    await admin.query(sql, [Math.ceil(rows * share)]);
  }
  await admin.query('ALTER TABLE outbox ENABLE TRIGGER place_event');
  // Without this the database plans its first queries as if all tables were empty.
  await admin.query('VACUUM ANALYZE');
}
