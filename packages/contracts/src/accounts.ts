import { MOST_SESSIONS, PASSWORD_LENGTH } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract, nextPage } from './contract.ts';
import {
  emailAddress,
  language,
  line,
  mobileNumber,
  newPassword,
  provider,
  shortCode,
  visitState,
} from './fields.ts';

const done = z.object({});
/** Made by the sender. The same request sent again, after an answer got lost, counts once. */
const id = z.uuid();
/** One that somebody already has. Rules for new ones may change, and old ones must go on working. */
const password = z.string().min(1).max(PASSWORD_LENGTH.max);
/** From the link in a letter. It stands behind the # of the address, which browsers send nowhere. */
const linkToken = z.string().regex(/^[\w-]{64}$/u);
/** From Google or Apple. Only they know how it is made. */
const visitCode = z.string().min(1).max(2000);
/** What the telephone is called, for the list of devices. */
const device = line(100);
/**
 * Whether the account with this number is theirs. It is asked for, as a mistake in this field, if nobody
 * has signed in with the number for long: it may have gone to somebody else meanwhile.
 */
const isMine = z.boolean().optional();

/*
 * No answer here tells whether an address or a telephone has an account. The first two always say the
 * same, and the rest is in a letter to that address. A code opens an account if there is none, so with
 * telephones there is nothing to tell, except to whoever has the code.
 */

export const signUp = defineContract({
  method: 'POST',
  path: '/api/v1/sign-ups',
  summary: 'Asks for an account. A letter with a link follows',
  body: z.object({ id, email: emailAddress(), password: newPassword(), language: language() }),
  response: z.object({ id }),
  status: 202,
});

export const askForNewPassword = defineContract({
  method: 'POST',
  path: '/api/v1/password-resets',
  summary: 'Asks for a new password. A letter with a link follows',
  body: z.object({ id, email: emailAddress(), language: language() }),
  response: z.object({ id }),
  status: 202,
});

export const confirmSignUp = defineContract({
  method: 'POST',
  path: '/api/v1/sign-ups/confirmations',
  summary: 'Opens the account with the link from the letter and its password, and signs in',
  body: z.object({ token: linkToken, password }),
  response: done,
  status: 201,
});

export const setNewPassword = defineContract({
  method: 'POST',
  path: '/api/v1/password-resets/confirmations',
  summary: 'Sets a new password with the link from the letter, and signs out everywhere',
  body: z.object({ token: linkToken, password: newPassword() }),
  response: done,
});

export const objectToRecovery = defineContract({
  method: 'POST',
  path: '/api/v1/recovery-objections',
  summary: 'Stops our team from giving the account to somebody else, with the link from the letter',
  body: z.object({ token: linkToken }),
  response: done,
});

export const signIn = defineContract({
  method: 'POST',
  path: '/api/v1/sessions',
  summary: 'Signs this browser in. The session is in a cookie',
  body: z.object({ email: emailAddress(), password }),
  response: done,
  status: 201,
});

export const signInWithApp = defineContract({
  method: 'POST',
  path: '/api/v1/app-sessions',
  summary: 'Signs a telephone in. The app sends the token with each request, as a Bearer token',
  body: z.object({ email: emailAddress(), password, device }),
  response: z.object({ token: z.string() }),
  status: 201,
});

export const askForCode = defineContract({
  method: 'POST',
  path: '/api/v1/phone-codes',
  summary: 'Asks for a code to sign in with a telephone number. It comes as a text message',
  body: z.object({ id, phone: mobileNumber(), language: language() }),
  response: z.object({ id }),
  status: 202,
});

export const signInWithCode = defineContract({
  method: 'POST',
  path: '/api/v1/phone-codes/confirmations',
  summary: 'Signs this browser in with the code, and opens an account if the number has none',
  body: z.object({ id, code: shortCode(), isMine }),
  response: done,
  status: 201,
});

export const signInWithCodeInApp = defineContract({
  method: 'POST',
  path: '/api/v1/app-sessions/with-code',
  summary: 'Signs a telephone in with the code, and opens an account if the number has none',
  body: z.object({ id, code: shortCode(), isMine, device }),
  response: z.object({ token: z.string() }),
  status: 201,
});

/*
 * Signing in with a profile at Google or Apple. The browser first asks where to go. From there it comes
 * back with a form, which leads on to a page of ours. That page finishes the visit.
 */

export const goToProvider = defineContract({
  method: 'POST',
  path: '/api/v1/provider-visits',
  summary: 'Tells where to sign in at Google or Apple. Only the same browser can finish the visit',
  body: z.object({ provider: provider(), language: language() }),
  response: z.object({ address: z.url() }),
  status: 201,
});

export const returnFromProvider = defineContract({
  method: 'POST',
  path: '/api/v1/provider-visits/returns',
  summary: 'To where Google and Apple send the browser back',
  // Whoever has changed their mind comes back without a code.
  body: z.object({ code: visitCode.optional(), state: visitState() }),
  response: nextPage,
  isFromElsewhere: true,
  status: 303,
});

export const signInWithProvider = defineContract({
  method: 'POST',
  path: '/api/v1/provider-visits/confirmations',
  summary: 'Signs this browser in after its visit, and opens an account if there is none',
  body: z.object({ code: visitCode, state: visitState() }),
  response: z.object({
    /**
     * Not signed in yet: Google or Apple does not run the mailbox of this address, so we have sent a
     * code there. That is so for every such address, whether it has an account or not.
     */
    letter: z.object({ id, email: z.string() }).nullable(),
  }),
});

export const signInWithMailedCode = defineContract({
  method: 'POST',
  path: '/api/v1/provider-visits/codes',
  summary: 'Signs this browser in with the code from the letter that follows some visits',
  body: z.object({ id, code: shortCode() }),
  response: done,
  status: 201,
});

export const listSessions = defineContract({
  method: 'GET',
  path: '/api/v1/sessions',
  summary: 'The devices on which you are signed in, the one used last first',
  response: z.object({
    sessions: z
      .array(
        z.object({
          id,
          kind: z.enum(['web', 'app']),
          /** Such as "Firefox, Windows". Empty if we do not know it. */
          device: z.string(),
          /** Whether it is the one that asks. */
          isCurrent: z.boolean(),
          createdAt: z.iso.datetime(),
          lastUsedAt: z.iso.datetime(),
        }),
      )
      .max(MOST_SESSIONS),
  }),
});

export const endSession = defineContract({
  method: 'DELETE',
  path: '/api/v1/sessions/{id}',
  summary: 'Signs one of your devices out',
  params: z.object({ id }),
  response: done,
});

export const endOtherSessions = defineContract({
  method: 'DELETE',
  path: '/api/v1/sessions',
  summary: 'Signs all your devices out, except the one that asks',
  response: done,
});

export const signOut = defineContract({
  method: 'DELETE',
  path: '/api/v1/sessions/current',
  summary: 'Signs the device that asks out',
  response: done,
});

export type AccountWish = z.output<typeof signUp.body>;
export type NewPasswordWish = z.output<typeof askForNewPassword.body>;
export type LinkAndPassword = z.output<typeof confirmSignUp.body>;
export type Credentials = z.output<typeof signIn.body>;
export type CodeWish = z.output<typeof askForCode.body>;
export type PhoneCode = z.output<typeof signInWithCode.body>;
export type ProviderWish = z.output<typeof goToProvider.body>;
export type ProviderVisit = z.output<typeof signInWithProvider.body>;
export type ProviderAnswer = z.output<typeof signInWithProvider.response>;
export type MailedCode = z.output<typeof signInWithMailedCode.body>;
export type OpenSession = z.output<typeof listSessions.response>['sessions'][number];
