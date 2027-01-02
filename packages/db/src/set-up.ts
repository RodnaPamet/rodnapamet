import { execFile } from 'node:child_process';
import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';
import path from 'node:path';
import { promisify } from 'node:util';
import pg from 'pg';

/** Where the database is, for each role that opens it. Only the set-up knows all five. */
export interface Addresses {
  /** May create roles and databases, and leads to a database that exists already. */
  readonly admin: string;
  /** Owns the tables and runs the migrations. */
  readonly owner: string;
  /** Answers people's requests. */
  readonly app: string;
  /** The worker and sign-in. */
  readonly system: string;
  /** Reads everything once a day, for the copy that another company keeps. */
  readonly backup: string;
}

const PACKAGE = path.join(import.meta.dirname, '..');
const RIGHTS = ['rolsuper', 'rolcreatedb', 'rolcreaterole', 'rolreplication', 'rolbypassrls'];

export function addressesFrom(
  environment: Readonly<Record<string, string | undefined>>,
): Addresses {
  const addressIn = (name: string, role?: string) => {
    const address = environment[name];
    if (!address) throw new Error(`${name} is missing.`);
    if (role && URL.parse(address)?.username !== role) {
      throw new Error(`${name} is not for the role ${role}.`);
    }
    return address;
  };
  return {
    admin: addressIn('ADMIN_DATABASE_URL'),
    owner: addressIn('OWNER_DATABASE_URL', 'rodnapamet_owner'),
    app: addressIn('APP_DATABASE_URL', 'rodnapamet_app'),
    system: addressIn('SYSTEM_DATABASE_URL', 'rodnapamet_system'),
    backup: addressIn('BACKUP_DATABASE_URL', 'rodnapamet_backup'),
  };
}

/**
 * Makes everything that the site needs in a database server: roles with the passwords from their
 * addresses, the database and its tables. Runs before every deployment and changes only what differs.
 * The administrator need not be a superuser, because nobody who rents a server gets one.
 */
export async function setUp({ admin, owner, app, system, backup }: Addresses): Promise<void> {
  const client = new pg.Client({ connectionString: admin });
  await client.connect();
  try {
    for (const address of [owner, app, system, backup]) await setUpRole(client, new URL(address));
    await createDatabase(client, new URL(owner));
  } finally {
    await client.end();
  }
  await promisify(execFile)('node_modules/.bin/prisma', ['migrate', 'deploy'], {
    cwd: PACKAGE,
    env: { ...process.env, OWNER_DATABASE_URL: owner },
  });
}

async function setUpRole(client: pg.Client, { username, password }: URL): Promise<void> {
  const role = pg.escapeIdentifier(username);
  const { rows } = await client.query<{ excess: boolean }>(
    `SELECT ${RIGHTS.join(' OR ')} AS excess FROM pg_roles WHERE rolname = $1`,
    [username],
  );
  // A new role may do nothing but sign in.
  if (!rows[0]) await client.query(`CREATE ROLE ${role} LOGIN`);
  if (rows[0]?.excess) {
    throw new Error(`The role ${username} exists and can do more than it should.`);
  }
  if (password) {
    const verifier = verifierOf(decodeURIComponent(password));
    await client.query(`ALTER ROLE ${role} PASSWORD ${pg.escapeLiteral(verifier)}`);
  }
}

/**
 * The same order of letters as in our tests, whatever the server prefers. Since version 17 PostgreSQL
 * brings it along. Before that it came from the operating system, which a hosting company may change.
 */
export const orderOfLetters = (version: number) =>
  version >= 17
    ? "LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8' LOCALE 'C'"
    : "LOCALE 'C.UTF-8'";

async function createDatabase(client: pg.Client, { username, pathname }: URL): Promise<void> {
  const name = decodeURIComponent(pathname.slice(1));
  const { rowCount } = await client.query('SELECT FROM pg_database WHERE datname = $1', [name]);
  if (rowCount) return;
  const [database, owner] = [pg.escapeIdentifier(name), pg.escapeIdentifier(username)];
  // Whoever is no superuser may give a database only to a role that they can act as.
  await client.query(`GRANT ${owner} TO CURRENT_USER WITH INHERIT FALSE, SET TRUE`);
  const server = await client.query<{ version: number }>(
    "SELECT current_setting('server_version_num')::int / 10000 AS version",
  );
  await client.query(
    `CREATE DATABASE ${database} OWNER ${owner} TEMPLATE template0 ENCODING 'UTF8'
     ${orderOfLetters(server.rows[0]?.version ?? 0)}`,
  );
}

/**
 * What PostgreSQL stores in place of a password (RFC 5803). Computed here, the password never becomes
 * part of a command, which servers write to their log.
 */
export function verifierOf(password: string, salt = randomBytes(16)): string {
  const iterations = 4096;
  const salted = pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  const keyFor = (text: string) => createHmac('sha256', salted).update(text).digest();
  const storedKey = createHash('sha256').update(keyFor('Client Key')).digest('base64');
  const serverKey = keyFor('Server Key').toString('base64');
  return `SCRAM-SHA-256$${iterations}:${salt.toString('base64')}$${storedKey}:${serverKey}`;
}
