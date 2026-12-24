import { PASSKEY_MINUTES } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';

/*
 * A passkey is a pair of keys on a telephone or a computer, which opens with a finger, a face or the code
 * of the screen. It signs a question of ours, and we keep only the half that can check the signature.
 * What goes to the browser and what comes back is named as in the standard, so that the page hands it on
 * as it is: https://www.w3.org/TR/webauthn-3/
 */

/** Bytes as browsers write them in JSON. */
const bytes = (longest: number) =>
  z
    .string()
    .max(longest)
    .regex(/^[\w-]+$/u);
const question = z.string();
const timeout = z.literal(PASSKEY_MINUTES * 60_000);
const type = z.literal('public-key');
/** What the browser has done: our question again, and for which page it was. */
const clientDataJSON = bytes(4000);
/** What the telephone or the computer says: for which site it was, and whether it knew who asked. */
const authenticatorData = bytes(4000);

export const beginPasskey = defineContract({
  method: 'POST',
  path: '/api/v1/account/passkey-challenges',
  summary: 'What a device needs to make a passkey for you. Needs a session that has just begun',
  response: z.object({
    rp: z.object({ id: z.string(), name: z.string() }),
    user: z.object({ id: z.string(), name: z.string(), displayName: z.string() }),
    challenge: question,
    pubKeyCredParams: z.array(z.object({ type, alg: z.number().int() })),
    timeout,
    /** A device that has one of these makes no second one. */
    excludeCredentials: z.array(z.object({ type, id: z.string() })),
    authenticatorSelection: z.object({
      residentKey: z.literal('required'),
      requireResidentKey: z.literal(true),
      userVerification: z.literal('required'),
    }),
    attestation: z.literal('none'),
  }),
  status: 201,
});

export const addPasskey = defineContract({
  method: 'POST',
  path: '/api/v1/account/passkeys',
  summary: 'Keeps the passkey that this device has just made for you',
  body: z.object({ clientDataJSON, authenticatorData, publicKey: bytes(1000) }),
  response: z.object({}),
  status: 201,
});

export const removePasskey = defineContract({
  method: 'DELETE',
  path: '/api/v1/account/passkeys/{id}',
  summary: 'Nobody signs in with this passkey any more. Needs a session that has just begun',
  params: z.object({ id: z.uuid() }),
  response: z.object({}),
});

export const askPasskey = defineContract({
  method: 'POST',
  path: '/api/v1/passkey-challenges',
  summary: 'What a device needs to sign in with a passkey',
  response: z.object({
    challenge: question,
    rpId: z.string(),
    timeout,
    userVerification: z.literal('required'),
  }),
  status: 201,
});

export const signInWithPasskey = defineContract({
  method: 'POST',
  path: '/api/v1/sessions/passkeys',
  // "not_found" is the answer when it was removed here and the device does not know that yet.
  summary: 'Signs this browser in with a passkey, which stands for both steps',
  body: z.object({ id: bytes(1364), clientDataJSON, authenticatorData, signature: bytes(1000) }),
  response: z.object({}),
  status: 201,
});

export type PasskeyWish = z.output<typeof beginPasskey.response>;
export type NewPasskey = z.output<typeof addPasskey.body>;
export type PasskeyQuestion = z.output<typeof askPasskey.response>;
export type PasskeyAnswer = z.output<typeof signInWithPasskey.body>;
