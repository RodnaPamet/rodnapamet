import { RECOVERY_CODES } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { line, shortCode } from './fields.ts';

/*
 * Members with an authenticator app show two things when they sign in. After the first, whichever it is,
 * the answer is the error "second_step" with an id. That id and a code from the app begin the session.
 */

/** From the error. Only whoever has shown the first thing has it. */
const id = z.uuid();
/** From the app, or one of the recovery codes. */
const code = z.string().trim().min(1).max(60);
const recoveryCodes = z.array(z.string()).max(RECOVERY_CODES);

export const finishSignIn = defineContract({
  method: 'POST',
  path: '/api/v1/sessions/second-steps',
  summary: 'Signs this browser in with a code from the authenticator app, or with a recovery code',
  body: z.object({ id, code }),
  response: z.object({}),
  status: 201,
});

export const finishSignInInApp = defineContract({
  method: 'POST',
  path: '/api/v1/app-sessions/second-steps',
  summary: 'Signs a telephone in with a code from the authenticator app, or with a recovery code',
  body: z.object({ id, code, device: line(100) }),
  response: z.object({ token: z.string() }),
  status: 201,
});

export const addAuthenticator = defineContract({
  method: 'POST',
  path: '/api/v1/account/authenticator',
  summary: 'Makes the secret for an authenticator app. Needs a session that has just begun',
  response: z.object({
    /** For whoever types it instead of reading the picture. */
    key: z.string(),
    /** Opens the app if it is on the same telephone. */
    address: z.string(),
    /** The address as a QR code: a square of so many points, and the dark ones as a path for SVG. */
    picture: z.object({ size: z.number().int(), path: z.string() }),
  }),
  status: 201,
});

export const confirmAuthenticator = defineContract({
  method: 'PUT',
  path: '/api/v1/account/authenticator',
  summary: 'Turns the second step on with the first code, and signs all your other devices out',
  body: z.object({ code: shortCode() }),
  /** Shown once. Each works once instead of the app. */
  response: z.object({ recoveryCodes }),
});

export const removeAuthenticator = defineContract({
  method: 'DELETE',
  path: '/api/v1/account/authenticator',
  summary: 'Turns the second step off. Needs a session that has just begun',
  response: z.object({}),
});

export const renewRecoveryCodes = defineContract({
  method: 'POST',
  path: '/api/v1/account/recovery-codes',
  summary: 'Makes new recovery codes in place of the old. Needs a session that has just begun',
  response: z.object({ recoveryCodes }),
  status: 201,
});

export type SecondStep = z.output<typeof finishSignIn.body>;
export type AppToAdd = z.output<typeof addAuthenticator.response>;
export type RecoveryCodes = z.output<typeof confirmAuthenticator.response>;
