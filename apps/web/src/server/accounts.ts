import { returnFromProvider } from '@rodnapamet/contracts';
import * as accounts from '@rodnapamet/core/accounts';
import { systemClock } from '@rodnapamet/core/clock';
import { openProviders } from '@rodnapamet/core/providers';
import { openedDatabase } from './database.ts';
import { once } from './once.ts';
import { settings } from './settings.ts';

/** Google and Apple. They learn from us only this address, to which they send the browser back. */
const providers = once(() => {
  const { providers: keys, siteUrl } = settings();
  return openProviders({ keys, returnTo: siteUrl + returnFromProvider.path, clock: systemClock });
});

type Tools = accounts.VisitTools &
  accounts.SecondStepTools &
  accounts.PasskeyTools &
  accounts.SessionTools;

const tools = (): Tools => ({
  database: openedDatabase(),
  clock: systemClock,
  linkSecret: settings().linkSecret,
  secondStepKeys: settings().secondStepKeys,
  siteUrl: settings().siteUrl,
  providers: providers(),
});

/** Leaves the last of what a use case needs to this file, so that routes never hold the database. */
const withTools =
  <Asked extends unknown[], Answer>(useCase: (...asked: [...Asked, Tools]) => Answer) =>
  (...asked: Asked): Answer =>
    useCase(...asked, tools());

export const whoHas = withTools(accounts.recognise);
export const wishForAccount = withTools(accounts.wishForAccount);
export const openAccount = withTools(accounts.openAccount);
export const wishForPassword = withTools(accounts.wishForPassword);
export const replacePassword = withTools(accounts.replacePassword);
export const objectToRecovery = withTools(accounts.objectToRecovery);
export const signIn = withTools(accounts.signIn);
export const wishForCode = withTools(accounts.wishForCode);
export const signInWithCode = withTools(accounts.signInWithCode);
export const finishSignIn = withTools(accounts.finishSignIn);
export const goToProvider = withTools(accounts.goToProvider);
export const signInWithProvider = withTools(accounts.signInWithProvider);
export const signInWithMailedCode = withTools(accounts.signInWithMailedCode);
export const signOut = withTools(accounts.signOut);
export const sessionsOf = withTools(accounts.sessionsOf);
export const endSession = withTools(accounts.endSession);
export const endOtherSessions = withTools(accounts.endOtherSessions);
export const profileOf = withTools(accounts.profileOf);
export const fillInProfile = withTools(accounts.fillInProfile);
export const changeName = withTools(accounts.changeName);
export const accountOf = withTools(accounts.accountOf);
export const wishForContact = withTools(accounts.wishForContact);
export const changeContact = withTools(accounts.changeContact);
export const removeContact = withTools(accounts.removeContact);
export const changePassword = withTools(accounts.changePassword);
export const copyOwn = withTools(accounts.copyOwn);
export const leave = withTools(accounts.leave);
export const stay = withTools(accounts.stay);
export const startApp = withTools(accounts.startApp);
export const confirmApp = withTools(accounts.confirmApp);
export const removeApp = withTools(accounts.removeApp);
export const renewRecoveryCodes = withTools(accounts.renewRecoveryCodes);
export const beginPasskey = withTools(accounts.beginPasskey);
export const addPasskey = withTools(accounts.addPasskey);
export const removePasskey = withTools(accounts.removePasskey);
export const askPasskey = withTools(accounts.askPasskey);
export const signInWithPasskey = withTools(accounts.signInWithPasskey);
