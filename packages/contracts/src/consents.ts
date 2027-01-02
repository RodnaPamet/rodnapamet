import { CONSENT_WAYS, PURPOSES } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import {
  emailAddress,
  language,
  letterToken,
  mobileNumber,
  reason,
  slipCode,
  textVersion,
} from './fields.ts';

/*
 * Somebody lets us do something that we may not do otherwise. Every purpose is asked for alone, and what
 * somebody agrees to can be taken back as easily as it was given.
 */

const id = z.uuid();

const standing = z.object({
  id,
  /** What somebody has given to a member to bring it here is "photo" as well, and what belongs to a recording "recording": older apps know no other words. */
  purpose: z.enum(PURPOSES).exclude(['lent', 'named', 'remembered']),
  /** Word for word what they have agreed to. */
  text: z.string(),
  language: language(),
  way: z.enum(CONSENT_WAYS),
  givenAt: z.iso.datetime(),
  /** The photograph or recording that it is about, as long as everybody can see that on the site. */
  item: z.object({ id, title: z.string() }).nullable(),
});

export const listConsents = defineContract({
  method: 'GET',
  path: '/api/v1/consents',
  summary: 'To what you have agreed and have not taken back',
  response: z.object({ consents: z.array(standing) }),
});

export const giveConsent = defineContract({
  method: 'POST',
  path: '/api/v1/consents',
  summary: 'Agrees to something. Needs an e-mail address in your account, because news goes there',
  // You choose the id, so that the same request sent twice is one consent. We refuse "body.textVersion" if
  // we ask in newer words by now. Then the page has to be opened again.
  body: z.object({
    id,
    purpose: z.enum(['news']),
    textVersion: textVersion(),
    language: language(),
  }),
  response: z.object({}),
  status: 201,
});

/*
 * News for people without an account. As for an account, the answer is the same for every address, and
 * the rest is in a letter: api/v1/sign-ups.
 */

export const askForNews = defineContract({
  method: 'POST',
  path: '/api/v1/news-readers',
  summary: 'Asks for our news without an account. A letter with a link follows',
  body: z.object({ id, email: emailAddress(), language: language() }),
  response: z.object({ id }),
  status: 202,
});

export const joinNews = defineContract({
  method: 'POST',
  path: '/api/v1/news-readers/confirmations',
  summary: 'Agrees to our news with the link from the letter',
  // For "body.textVersion" the same goes as for members.
  body: z.object({ token: letterToken(), textVersion: textVersion(), language: language() }),
  response: z.object({}),
  status: 201,
});

export const takeBackConsent = defineContract({
  method: 'DELETE',
  path: '/api/v1/consents/{id}',
  summary: 'Takes a consent back, and with it what we keep because of it',
  params: z.object({ id }),
  response: z.object({}),
});

export const openSlip = defineContract({
  method: 'POST',
  path: '/api/v1/consent-slips',
  summary: 'What somebody without an account has agreed to, for whoever has the code on their slip',
  // In the body, because addresses end up in logs and in the history of a browser.
  body: z.object({ code: slipCode() }),
  response: z.object({ language: language(), consents: z.array(standing) }),
});

export const takeBackWithSlip = defineContract({
  method: 'POST',
  path: '/api/v1/consent-slips/withdrawals',
  summary: 'Takes a consent back with the code on a slip',
  body: z.object({ code: slipCode(), consent: id }),
  response: z.object({}),
});

/**
 * Finds what somebody who calls has agreed to. The body holds what they say about themselves: the code on
 * their slip, or how we know them. An empty answer does not say whether we know them at all.
 */
export const findConsents = defineContract({
  method: 'POST',
  path: '/api/v1/staff/consent-searches',
  summary: 'Shows our team what a caller has agreed to, after a reason that stays written down',
  body: z.discriminatedUnion('by', [
    z.object({ by: z.literal('code'), code: slipCode(), reason: reason() }),
    z.object({ by: z.literal('email'), email: emailAddress(), reason: reason() }),
    z.object({ by: z.literal('phone'), phone: mobileNumber(), reason: reason() }),
    z.object({ by: z.literal('id'), id, reason: reason() }),
    // All consents to one photograph or recording. Whose they are is known only to whoever has asked these people.
    z.object({ by: z.literal('item'), item: id, reason: reason() }),
  ]),
  response: z.object({ consents: z.array(standing) }),
});

export const takeBackForCaller = defineContract({
  method: 'DELETE',
  path: '/api/v1/staff/consents/{id}',
  summary: 'Takes a consent back for somebody who has called, for our team',
  params: z.object({ id }),
  response: z.object({}),
});

export const agreeToPicture = defineContract({
  method: 'POST',
  path: '/api/v1/archive/items/{id}/consents',
  summary: 'Writes down that somebody agrees to be seen in a photograph that you are bringing',
  params: z.object({ id }),
  body: z.object({
    // You choose it, so that the same request sent twice is one consent.
    id,
    /** "tap" is your own consent. Otherwise somebody has said it to you or has signed it. */
    way: z.enum(CONSENT_WAYS),
    textVersion: textVersion(),
    language: language(),
  }),
  /** The code is for the slip of whoever has agreed. With it they can take their consent back. */
  response: z.object({ code: z.string().nullable() }),
  status: 201,
});

export const addGiver = defineContract({
  method: 'POST',
  path: '/api/v1/archive/givers',
  summary: 'Writes down that somebody gives you their photographs and documents for the archive',
  body: z.object({
    // You choose it, so that the same request sent twice is one consent. Your drafts name the giver by it.
    id,
    way: z.enum(CONSENT_WAYS).exclude(['tap']),
    textVersion: textVersion(),
    language: language(),
  }),
  /** For the slip of whoever has agreed. With it they can take their consent back. */
  response: z.object({ code: z.string() }),
  status: 201,
});

export type StandingConsent = z.output<typeof standing>;
export type NewConsent = z.output<typeof giveConsent.body>;
export type NewsWish = z.output<typeof askForNews.body>;
export type NewsConsent = z.output<typeof joinNews.body>;
export type ConsentsWish = z.output<typeof findConsents.body>;
export type OpenedSlip = z.output<typeof openSlip.response>;
export type SlipWithdrawal = z.output<typeof takeBackWithSlip.body>;
