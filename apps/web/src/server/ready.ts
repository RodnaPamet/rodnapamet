import { openedDatabase } from './database.ts';

/** Whether this server can do its work. Later steps add what else it can not do without. */
export const isReady = () => openedDatabase().requests.isReachable();
