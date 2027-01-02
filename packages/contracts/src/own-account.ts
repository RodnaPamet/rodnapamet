import { MOST_PASSKEYS } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import {
  emailAddress,
  language,
  leavesAt,
  mobileNumber,
  newPassword,
  shortCode,
} from './fields.ts';

const done = z.object({});
/** Made by the sender. The same request sent again, after an answer got lost, counts once. */
const id = z.uuid();
const kind = z.enum(['email', 'phone']);

/*
 * Whatever changes with what somebody signs in needs a session that has just begun. Otherwise the answer
 * is "sign_in_again". The old address hears of each change, and with it the account can be taken back.
 */

export const getAccount = defineContract({
  method: 'GET',
  path: '/api/v1/account',
  summary: 'With what you sign in',
  response: z.object({
    email: z.string().nullable(),
    phone: z.string().nullable(),
    hasPassword: z.boolean(),
    /** Until when you may change them. Null if you have to sign in again first. */
    canChangeUntil: z.iso.datetime().nullable(),
    /** Null if one thing is enough to sign in. Otherwise a code from an app is asked for as well. */
    secondStep: z
      .object({ since: z.iso.datetime(), recoveryCodesLeft: z.number().int() })
      .nullable(),
    /** The devices that can sign you in by themselves, the newest first. */
    passkeys: z
      .array(
        z.object({
          id: z.uuid(),
          /** Such as "Safari, iPhone". Empty if we do not know it. */
          device: z.string(),
          since: z.iso.datetime(),
          lastUsedAt: z.iso.datetime().nullable(),
        }),
      )
      .max(MOST_PASSKEYS),
    leavesAt: leavesAt(),
    /** Whether what everybody sees of your items stays without you, if you leave. */
    itemsStay: z.boolean(),
    /** How many of your items could stay. */
    itemsThatMayStay: z.number().int().min(0),
  }),
});

export const askForContactCode = defineContract({
  method: 'POST',
  path: '/api/v1/account/contact-codes',
  summary: 'Sends a code to an address or a telephone that you want to add, or to have instead',
  // The answer does not tell that somebody else has it. Only whoever has the code finds out.
  body: z.discriminatedUnion('kind', [
    z.object({ id, kind: z.literal('email'), email: emailAddress() }),
    z.object({ id, kind: z.literal('phone'), phone: mobileNumber() }),
  ]),
  response: z.object({ id }),
  status: 202,
});

export const changeContact = defineContract({
  method: 'PUT',
  path: '/api/v1/account/contact',
  summary: 'Adds the address or the telephone to which the code went, in place of the old one',
  body: z.object({ id, code: shortCode() }),
  response: done,
});

export const removeContact = defineContract({
  method: 'DELETE',
  path: '/api/v1/account/contacts/{kind}',
  summary:
    'Removes the address, together with the password, or the telephone. One of them must stay',
  params: z.object({ kind }),
  response: done,
});

export const changePassword = defineContract({
  method: 'PUT',
  path: '/api/v1/account/password',
  summary: 'Sets the password, and signs all your other devices out',
  body: z.object({ password: newPassword() }),
  response: done,
});

export const leave = defineContract({
  method: 'POST',
  path: '/api/v1/account/departure',
  summary: 'Deletes your account and everything in it, two weeks from now',
  /** With "stay" the items that everybody sees stay in the archive, without you. Ask again to change it. */
  query: z.object({ items: z.enum(['stay', 'go']).optional() }),
  response: done,
});

export const stay = defineContract({
  method: 'DELETE',
  path: '/api/v1/account/departure',
  summary: 'Keeps your account after all',
  response: done,
});

export const copyAccount = defineContract({
  method: 'POST',
  path: '/api/v1/account/copy',
  summary: 'Gives you a copy of everything that we keep about you',
  body: z.object({ language: language() }),
  response: z.object({
    madeAt: z.iso.datetime(),
    sections: z.array(
      z.object({
        name: z.string(),
        title: z.string(),
        /** Whether there are more entries than fit into the copy. */
        more: z.boolean(),
        /** The latest first. What we do not know is not there. */
        entries: z.array(
          z.array(
            z.object({
              name: z.string(),
              title: z.string(),
              /** As we keep it. */
              value: z.union([z.string(), z.number(), z.boolean()]),
              /** As one reads it, in the language of the copy. */
              text: z.string(),
            }),
          ),
        ),
      }),
    ),
  }),
});

export type OwnAccount = z.output<typeof getAccount.response>;
export type AccountCopy = z.output<typeof copyAccount.response>;
export type ContactKind = z.output<typeof kind>;
export type ContactWish = z.output<typeof askForContactCode.body>;
export type ContactCode = z.output<typeof changeContact.body>;
