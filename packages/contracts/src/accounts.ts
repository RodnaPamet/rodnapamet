import { MOST_SESSIONS, PASSWORD_LENGTH } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { ACCOUNT_LIMITS, emailAddress, language, line, mobileNumber } from './fields.ts';

const done = z.object({});
/** Made by the sender. The same request sent again, after an answer got lost, counts once. */
const id = z.uuid();
/** One that somebody chooses. The server also refuses those that are easy to guess. */
const newPassword = z.string().min(PASSWORD_LENGTH.min).max(PASSWORD_LENGTH.max);
/** One that somebody already has. Rules for new ones may change, and old ones must go on working. */
const password = z.string().min(1).max(PASSWORD_LENGTH.max);
/** From the link in a letter. It stands behind the # of the address, which browsers send nowhere. */
const linkToken = z.string().regex(/^[\w-]{64}$/u);
/** From the text message. Telephones show it in two groups, and so do people type it. */
const code = z
  .string()
  .max(20)
  .overwrite((text) => text.replaceAll(/\s/gu, ''))
  .regex(new RegExp(`^\\d{${ACCOUNT_LIMITS.code}}$`, 'u'));
/** What the telephone is called, for the list of devices. */
const device = line(100);

/*
 * No answer here tells whether an address or a telephone has an account. The first two always say the
 * same, and the rest is in a letter to that address. A code opens an account if there is none, so with
 * telephones there is nothing to tell.
 */

export const signUp = defineContract({
  method: 'POST',
  path: '/api/v1/sign-ups',
  summary: 'Asks for an account. A letter with a link follows',
  body: z.object({ id, email: emailAddress(), password: newPassword, language: language() }),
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
  body: z.object({ token: linkToken, password: newPassword }),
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
  body: z.object({ id, code }),
  response: done,
  status: 201,
});

export const signInWithCodeInApp = defineContract({
  method: 'POST',
  path: '/api/v1/app-sessions/with-code',
  summary: 'Signs a telephone in with the code, and opens an account if the number has none',
  body: z.object({ id, code, device }),
  response: z.object({ token: z.string() }),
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
export type OpenSession = z.output<typeof listSessions.response>['sessions'][number];
