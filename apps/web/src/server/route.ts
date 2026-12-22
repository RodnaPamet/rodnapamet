import { writeLog } from '@rodnapamet/core/log';
import { VISITOR } from '@rodnapamet/domain';
import { createKernel } from '../http/kernel.ts';
import { mayEnter } from '../http/wall.ts';
import { openedDatabase } from './database.ts';
import { settings } from './settings.ts';

/** The only way to make an address of the API: rule R3 accepts nothing else. */
export const defineRoute = createKernel({
  mayEnter: ({ headers }) => mayEnter(headers, settings().stagingPassword),
  // Nobody can sign in before step 3.1, so everybody is a visitor.
  viewerOf: () => Promise.resolve(VISITOR),
  ledger: () => openedDatabase().requests,
  secret: () => settings().rateLimitSecret,
  log: writeLog,
});
