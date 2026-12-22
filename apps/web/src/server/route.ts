import { VISITOR } from '@rodnapamet/domain';
import { createKernel } from '../http/kernel.ts';
import { writeRecord } from '../http/record.ts';
import { openedDatabase, setting } from './database.ts';

/** The only way to make an address of the API: rule R3 accepts nothing else. */
export const defineRoute = createKernel({
  // Nobody can sign in before step 3.1, so everybody is a visitor.
  viewerOf: () => Promise.resolve(VISITOR),
  ledger: () => openedDatabase().requests,
  secret: () => setting('RATE_LIMIT_SECRET'),
  log: writeRecord,
});
