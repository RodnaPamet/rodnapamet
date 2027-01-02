import { openedDatabase } from './database.ts';
import { settings } from './settings.ts';

/**
 * Whether this server can do its work. While the site is closed that is to say so, and it has to say it also when
 * the database is what is being put in order.
 */
export const isReady = async () =>
  settings().closedPassword !== undefined || openedDatabase().requests.isReachable();
