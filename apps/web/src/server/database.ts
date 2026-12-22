import { openDatabase, type Database } from '@rodnapamet/db';

let database: Database | undefined;

/** Opened when it is first needed, so that the site can be built without one. */
export const openedDatabase = () =>
  (database ??= openDatabase({
    appUrl: setting('APP_DATABASE_URL'),
    systemUrl: setting('SYSTEM_DATABASE_URL'),
  }));

/** Step 1.8 reads all settings in one place when the server starts. Until then: here. */
export function setting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`The setting ${name} is missing.`);
  return value;
}
