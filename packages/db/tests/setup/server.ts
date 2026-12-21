import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import type { TestProject } from 'vitest/node';

const PACKAGE = path.join(import.meta.dirname, '../..');
/** The address that "pnpm db:start" serves. */
const LOCAL = 'postgres://postgres@127.0.0.1:54329/postgres';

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
  await admin.query(readFileSync(path.join(PACKAGE, 'prisma/roles.sql'), 'utf8'));
  await admin.query(`CREATE DATABASE ${template} OWNER rodnapamet_owner`);
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: PACKAGE,
    env: { ...process.env, OWNER_DATABASE_URL: urlFor(adminUrl, template, 'rodnapamet_owner') },
    stdio: 'pipe',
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
