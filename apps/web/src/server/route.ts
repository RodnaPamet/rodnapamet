import { writeLog } from '@rodnapamet/core/log';
import { createKernel } from '../http/kernel.ts';
import { tokenOf } from '../http/session.ts';
import { turnedAway } from '../http/wall.ts';
import { whoHas } from './accounts.ts';
import { openedDatabase } from './database.ts';
import { waitedSoFar } from './measure.ts';
import { settings } from './settings.ts';

/** The only way to make an address of the API: rule R3 accepts nothing else. */
export const defineRoute = createKernel({
  turnsAway: ({ headers }) => turnedAway(headers, settings()),
  whoAsks: async (request) => {
    const token = tokenOf(request);
    return token === undefined ? undefined : whoHas(token);
  },
  callerHeader: () => settings().callerHeader,
  ledger: () => openedDatabase().requests,
  secret: () => settings().rateLimitSecret,
  log: (record) => {
    writeLog({ ...waitedSoFar(), ...record });
  },
});
