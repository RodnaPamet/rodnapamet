import { spawn } from 'node:child_process';
import { once } from 'node:events';
import pg from 'pg';

/** How much a table holds: how many rows, and a number that is another one as soon as any value in them is. */
export interface Holding {
  readonly rows: number;
  readonly sum: string;
}

/** Every table with what it holds. */
export type Holdings = Readonly<Record<string, Holding>>;

/** Any number will do, as long as nothing else in this database takes the same one. */
const ONE_AT_A_TIME = 6300;

/** The same value has to read the same on every server. */
const ONE_WAY_TO_WRITE = `
  SET timezone = 'UTC'; SET datestyle = 'ISO, YMD'; SET intervalstyle = 'postgres';
  SET bytea_output = 'hex'; SET extra_float_digits = 1`;

/**
 * Does the work unless somebody else is at it, and says whether it did. If the connection breaks meanwhile, the
 * whole program ends: then another one may have begun.
 */
export const ifAlone = (url: string, work: () => Promise<void>): Promise<boolean> =>
  connected(url, async (client) => {
    const { rows } = await client.query<{ alone: boolean }>(
      'SELECT pg_try_advisory_lock($1) AS alone',
      [ONE_AT_A_TIME],
    );
    if (!rows[0]?.alone) return false;
    await work();
    return true;
  });

/**
 * Hands out the whole database as pg_dump writes it, and says what was in it at that moment. Meanwhile everybody
 * goes on with their work. The address is that of the role rodnapamet_backup.
 */
export const takeOut = (
  url: string,
  handOver: (dump: AsyncIterable<Uint8Array>) => Promise<void>,
): Promise<Holdings> =>
  connected(url, async (client) => {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const { rows } = await client.query<{ moment: string }>(
      'SELECT pg_export_snapshot() AS moment',
    );
    await handOver(dumpOf(client, rows[0]?.moment ?? ''));
    return holdingsOf(client);
  });

/** What is in a database now. */
export const holdingsAt = (url: string): Promise<Holdings> => connected(url, holdingsOf);

async function connected<T>(url: string, work: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: url, keepAlive: true });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

/** The program gets the address around it and not among its words, which every other program can read. */
async function* dumpOf(client: pg.Client, moment: string): AsyncGenerator<Uint8Array> {
  const program = spawn(
    'pg_dump',
    // Without the last word it refuses tables in which not everybody may see everything.
    ['--format=custom', `--snapshot=${moment}`, '--enable-row-security'],
    {
      env: {
        PATH: process.env['PATH'],
        NODE_ENV: process.env['NODE_ENV'],
        PGHOST: client.host,
        PGPORT: String(client.port),
        PGUSER: client.user,
        PGPASSWORD: client.password ?? '',
        PGDATABASE: client.database,
      },
      // What it says when it fails names tables, and nothing that is in them.
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  const end = once(program, 'close');
  // Whoever takes the dump hears of it only after the last piece.
  end.catch(() => undefined);
  yield* program.stdout;
  const [code] = (await end) as [number | null];
  if (code !== 0) throw new Error(`pg_dump ended with ${String(code)}.`);
}

async function holdingsOf(client: pg.Client): Promise<Holdings> {
  await client.query(ONE_WAY_TO_WRITE);
  const { rows: tables } = await client.query<{ name: string }>(`
    SELECT relname AS name FROM pg_class
    WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p') AND NOT relispartition
    ORDER BY relname`);
  const holdings: Record<string, Holding> = {};
  for (const { name } of tables) {
    // One after another: a connection answers one question at a time. The order of the rows does not matter.
    const { rows } = await client.query<Holding>(`
      SELECT count(*)::float8 AS rows, coalesce(sum(hashtextextended("the row"::text, 0)), 0)::text AS sum
      FROM ${pg.escapeIdentifier(name)} AS "the row"`);
    if (rows[0]) holdings[name] = rows[0];
  }
  return holdings;
}
