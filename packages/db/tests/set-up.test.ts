import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { describe, expect, inject, it, onTestFinished } from 'vitest';
import { addressesFrom, orderOfLetters, setUp, verifierOf, type Addresses } from '../src/set-up.ts';
import { urlFor } from './setup/server.ts';

const ROLES = ['admin', 'owner', 'app', 'system', 'backup'] as const;

/**
 * Addresses of a database and roles that do not exist yet, on a server that somebody rents: its
 * administrator may create both, but is no superuser and has no right to what others created.
 */
async function rentedServer() {
  const server = new pg.Client({ connectionString: inject('adminUrl') });
  await server.connect();
  const name = `rented_${randomBytes(6).toString('hex')}`;
  const nameOf = (role: string) => `${name}_${role}`;
  await server.query(`CREATE ROLE ${nameOf('admin')} LOGIN CREATEDB CREATEROLE`);
  onTestFinished(async () => {
    await server.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    for (const role of ROLES.toReversed()) {
      await server.query(`DROP ROLE IF EXISTS ${nameOf(role)}`);
    }
    await server.end();
  });
  const addresses: Addresses = {
    admin: urlFor(inject('adminUrl'), 'postgres', nameOf('admin')),
    owner: urlFor(inject('adminUrl'), name, nameOf('owner')),
    app: urlFor(inject('adminUrl'), name, nameOf('app')),
    system: urlFor(inject('adminUrl'), name, nameOf('system')),
    backup: urlFor(inject('adminUrl'), name, nameOf('backup')),
  };
  return { server, name, nameOf, addresses };
}

const withPassword = (address: string, password: string) =>
  Object.assign(new URL(address), { password }).href;

// Each of these starts the program for migrations, some twice. A busy computer needs its time for that.
describe('setting up a rented server', { timeout: 30_000 }, () => {
  it('makes the roles, the database and its tables', async () => {
    const { server, name, nameOf, addresses } = await rentedServer();
    await setUp(addresses);

    const databases = await server.query(
      'SELECT pg_get_userbyid(datdba) AS owner, datcollate FROM pg_database WHERE datname = $1',
      [name],
    );
    expect(databases.rows).toEqual([{ owner: nameOf('owner'), datcollate: 'C.UTF-8' }]);

    const inside = new pg.Client({ connectionString: addresses.owner });
    await inside.connect();
    const tables = await inside.query("SELECT FROM pg_tables WHERE tablename = 'audit_log'");
    await inside.end();
    expect(tables.rowCount).toBe(1);
  });

  it('gives the four roles no right that they do not need', async () => {
    const { server, nameOf, addresses } = await rentedServer();
    await setUp(addresses);
    const { rows } = await server.query(
      `SELECT rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls
       FROM pg_roles WHERE rolname = ANY($1)`,
      [['owner', 'app', 'system', 'backup'].map(nameOf)],
    );
    const onlyLogin = {
      rolcanlogin: true,
      rolsuper: false,
      rolcreatedb: false,
      rolcreaterole: false,
      rolreplication: false,
      rolbypassrls: false,
    };
    expect(rows).toEqual([onlyLogin, onlyLogin, onlyLogin, onlyLogin]);
  });

  it('can run before every deployment, and then changes the passwords', async () => {
    const { server, nameOf, addresses } = await rentedServer();
    const stored = async () => {
      const { rows } = await server.query<{ rolpassword: string }>(
        'SELECT rolpassword FROM pg_authid WHERE rolname = $1',
        [nameOf('app')],
      );
      return rows[0]?.rolpassword;
    };
    await setUp({ ...addresses, app: withPassword(addresses.app, 'first') });
    const first = await stored();
    expect(first).toMatch(/^SCRAM-SHA-256\$/u);

    await setUp({ ...addresses, app: withPassword(addresses.app, 'second') });
    expect(await stored()).toMatch(/^SCRAM-SHA-256\$/u);
    expect(await stored()).not.toBe(first);
  });

  it('stops when a role can do more than it should', async () => {
    const { server, nameOf, addresses } = await rentedServer();
    await server.query(`CREATE ROLE ${nameOf('app')} LOGIN BYPASSRLS`);
    await expect(setUp(addresses)).rejects.toThrow(
      `The role ${nameOf('app')} exists and can do more than it should.`,
    );
  });

  it('passes on why the tables could not be made', async () => {
    const { server, nameOf, addresses } = await rentedServer();
    await server.query(`CREATE ROLE ${nameOf('owner')} NOLOGIN`);
    await server.query(`GRANT ${nameOf('owner')} TO ${nameOf('admin')} WITH ADMIN OPTION`);
    await expect(setUp(addresses)).rejects.toThrow('User was denied access');
  });
});

it('computes what the server itself would store for a password', async () => {
  const { server, nameOf } = await rentedServer();
  const password = `it's "quoted" $1 \\ ${randomBytes(6).toString('hex')}`;
  await server.query(`ALTER ROLE ${nameOf('admin')} PASSWORD ${pg.escapeLiteral(password)}`);
  const { rows } = await server.query<{ rolpassword: string }>(
    'SELECT rolpassword FROM pg_authid WHERE rolname = $1',
    [nameOf('admin')],
  );
  const salt = /^SCRAM-SHA-256\$4096:([^$]+)\$/u.exec(rows[0]?.rolpassword ?? '')?.[1] ?? '';
  expect(verifierOf(password, Buffer.from(salt, 'base64'))).toBe(rows[0]?.rolpassword);
});

// The tests run on one version of PostgreSQL. deploy/try.sh sets up the one that servers have.
describe('the order of letters', () => {
  it('comes with PostgreSQL itself since version 17', () => {
    expect(orderOfLetters(18)).toContain('PROVIDER builtin');
    expect(orderOfLetters(17)).toContain('PROVIDER builtin');
  });

  it('comes from the operating system before that', () => {
    expect(orderOfLetters(16)).toBe("LOCALE 'C.UTF-8'");
  });
});

describe('the addresses', () => {
  const right = {
    ADMIN_DATABASE_URL: 'postgres://somebody@database/postgres',
    OWNER_DATABASE_URL: 'postgres://rodnapamet_owner@database/rodnapamet',
    APP_DATABASE_URL: 'postgres://rodnapamet_app@database/rodnapamet',
    SYSTEM_DATABASE_URL: 'postgres://rodnapamet_system@database/rodnapamet',
    BACKUP_DATABASE_URL: 'postgres://rodnapamet_backup@database/rodnapamet',
  };

  it('come from the environment', () => {
    expect(addressesFrom(right)).toEqual({
      admin: right.ADMIN_DATABASE_URL,
      owner: right.OWNER_DATABASE_URL,
      app: right.APP_DATABASE_URL,
      system: right.SYSTEM_DATABASE_URL,
      backup: right.BACKUP_DATABASE_URL,
    });
  });

  it.each(Object.keys(right))('need %s', (name) => {
    expect(() => addressesFrom({ ...right, [name]: '' })).toThrow(`${name} is missing.`);
  });

  it('are refused when two are swapped, because then people could change tables', () => {
    const swapped = { ...right, OWNER_DATABASE_URL: right.APP_DATABASE_URL };
    expect(() => addressesFrom(swapped)).toThrow(
      'OWNER_DATABASE_URL is not for the role rodnapamet_owner.',
    );
  });
});
