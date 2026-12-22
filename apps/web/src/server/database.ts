import { openDatabase } from '@rodnapamet/db';
import { once } from './once.ts';
import { settings } from './settings.ts';

/** Opened when it is first needed, so that the site can be built without one. */
export const openedDatabase = once(() => openDatabase(settings().database));
