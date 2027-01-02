import { randomBytes } from 'node:crypto';
import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { setUp } from '../../src/set-up.ts';

/** The address that "pnpm db:start" serves. */
export const LOCAL = 'postgres://postgres@127.0.0.1:54329/postgres';

declare module 'vitest' {
  interface ProvidedContext {
    /** Administrator's address, only for making databases and looking behind the policies. */
    adminUrl: string;
    template: string;
  }
}

/** Makes one migrated database per run. Every test file then copies it, which takes milliseconds. */
export default async function setup(project: TestProject) {
  const adminUrl = process.env['TEST_DATABASE_URL'] ?? LOCAL;
  const template = `test_${randomBytes(6).toString('hex')}`;
  const admin = new pg.Client({ connectionString: adminUrl, connectionTimeoutMillis: 5000 });
  try {
    await admin.connect();
  } catch (error) {
    throw new Error(
      'These tests need PostgreSQL. Run "pnpm db:start", or set TEST_DATABASE_URL to an administrator.',
      { cause: error },
    );
  }
  await setUp({
    admin: adminUrl,
    owner: urlFor(adminUrl, template, 'rodnapamet_owner'),
    app: urlFor(adminUrl, template, 'rodnapamet_app'),
    system: urlFor(adminUrl, template, 'rodnapamet_system'),
    backup: urlFor(adminUrl, template, 'rodnapamet_backup'),
  });
  project.provide('adminUrl', adminUrl);
  project.provide('template', template);

  return async () => {
    const { rows } = await admin.query<{ datname: string }>(
      'SELECT datname FROM pg_database WHERE starts_with(datname, $1)',
      [template],
    );
    for (const { datname } of rows) await admin.query(`DROP DATABASE ${datname} WITH (FORCE)`);
    await admin.end();
  };
}

export function urlFor(adminUrl: string, database: string, role?: string): string {
  const url = new URL(adminUrl);
  url.pathname = database;
  if (role) url.username = role;
  return url.href;
}
