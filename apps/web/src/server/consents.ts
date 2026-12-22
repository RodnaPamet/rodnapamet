import { systemClock } from '@rodnapamet/core/clock';
import * as consents from '@rodnapamet/core/consent';
import { openedDatabase } from './database.ts';

const tools = (): consents.ConsentTools => ({ database: openedDatabase(), clock: systemClock });

/** Leaves the last of what a use case needs to this file, so that routes never hold the database. */
const withTools =
  <Asked extends unknown[], Answer>(
    useCase: (...asked: [...Asked, consents.ConsentTools]) => Answer,
  ) =>
  (...asked: Asked): Answer =>
    useCase(...asked, tools());

export const consentsOf = withTools(consents.consentsOf);
export const agree = withTools(consents.agree);
export const takeBackOwn = withTools(consents.takeBackOwn);
export const openSlip = withTools(consents.openSlip);
export const takeBackByCode = withTools(consents.takeBackByCode);
