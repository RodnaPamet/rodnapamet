import { randomBytes, randomUUID } from 'node:crypto';
import type { Member } from '@rodnapamet/domain';
import pg from 'pg';
import { inject, onTestFinished } from 'vitest';
import { openDatabase, type Database } from '../../src/index.ts';
import { urlFor } from './server.ts';

export type Role =
  'rodnapamet_owner' | 'rodnapamet_app' | 'rodnapamet_system' | 'rodnapamet_backup';

export interface TestDatabase extends Database {
  /** Addresses for the roles, for tests of whoever opens the database by its settings. */
  readonly urls: Readonly<Record<'app' | 'system' | 'owner' | 'backup', string>>;
  /** Runs SQL past all policies, to prepare a test or to see what is really there. */
  readonly admin: pg.Client;
  /** Runs SQL as a role, with the setting exactly as given, as code that forgot something would. */
  readonly as: (role: Role, setting: string | undefined, sql: string) => Promise<pg.QueryResult>;
}

/** An empty, migrated database for one test. It disappears when the test ends. */
export async function testDatabase({ maxConnections = 3 } = {}): Promise<TestDatabase> {
  const adminUrl = inject('adminUrl');
  const template = inject('template');
  const name = `${template}_${randomBytes(6).toString('hex')}`;
  const server = new pg.Client({ connectionString: adminUrl });
  await server.connect();
  await server.query(`CREATE DATABASE ${name} TEMPLATE ${template} OWNER rodnapamet_owner`);

  const admin = new pg.Client({ connectionString: urlFor(adminUrl, name) });
  await admin.connect();
  const urls = {
    app: urlFor(adminUrl, name, 'rodnapamet_app'),
    system: urlFor(adminUrl, name, 'rodnapamet_system'),
    owner: urlFor(adminUrl, name, 'rodnapamet_owner'),
    backup: urlFor(adminUrl, name, 'rodnapamet_backup'),
  };
  const database = openDatabase({ appUrl: urls.app, systemUrl: urls.system, maxConnections });
  onTestFinished(async () => {
    await Promise.all([database.close(), admin.end()]);
    await server.query(`DROP DATABASE ${name} WITH (FORCE)`);
    await server.end();
  });

  return {
    ...database,
    urls,
    admin,
    as: async (role, setting, sql) => {
      const client = new pg.Client({ connectionString: urlFor(adminUrl, name, role) });
      await client.connect();
      try {
        await client.query('BEGIN');
        if (setting !== undefined) {
          await client.query("SELECT set_config('app.user_id', $1, true)", [setting]);
        }
        const result = await client.query(sql);
        await client.query('COMMIT');
        return result;
      } finally {
        await client.end();
      }
    },
  };
}

export const newMember = (): Member => ({ kind: 'member', id: randomUUID() });
