import { type Database, openDatabase } from '@rodnapamet/db';
import { settings } from './settings.ts';

/**
 * Next.js loads this file three times: for the pages, for the API and for the proxy. Kept here, each
 * of them would open its own connections, and the server has room for one set (deploy/google).
 */
const DATABASES = Symbol.for('rodnapamet.databases');

interface Shared {
  [DATABASES]?: Map<string, Database>;
}

/** Opened when it is first needed, so that the site can be built without one. */
export function openedDatabase(): Database {
  const { database } = settings();
  const shared = globalThis as typeof globalThis & Shared;
  const opened = (shared[DATABASES] = shared[DATABASES] ?? new Map<string, Database>());
  const known = opened.get(database.appUrl);
  if (known) return known;
  const first = openDatabase(database);
  opened.set(database.appUrl, first);
  return first;
}
