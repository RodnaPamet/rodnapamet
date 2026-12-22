import * as accounts from '@rodnapamet/core/accounts';
import { systemClock } from '@rodnapamet/core/clock';
import { openedDatabase } from './database.ts';
import { settings } from './settings.ts';

const tools = (): accounts.AccountTools & accounts.SessionTools => ({
  database: openedDatabase(),
  clock: systemClock,
  linkSecret: settings().linkSecret,
});

/** Leaves the last of what a use case needs to this file, so that routes never hold the database. */
const withTools =
  <Asked extends unknown[], Answer>(
    useCase: (...asked: [...Asked, ReturnType<typeof tools>]) => Answer,
  ) =>
  (...asked: Asked): Answer =>
    useCase(...asked, tools());

export const whoHas = withTools(accounts.recognise);
export const wishForAccount = withTools(accounts.wishForAccount);
export const openAccount = withTools(accounts.openAccount);
export const wishForPassword = withTools(accounts.wishForPassword);
export const replacePassword = withTools(accounts.replacePassword);
export const signIn = withTools(accounts.signIn);
export const wishForCode = withTools(accounts.wishForCode);
export const signInWithCode = withTools(accounts.signInWithCode);
export const signOut = withTools(accounts.signOut);
export const sessionsOf = withTools(accounts.sessionsOf);
export const endSession = withTools(accounts.endSession);
export const endOtherSessions = withTools(accounts.endOtherSessions);
