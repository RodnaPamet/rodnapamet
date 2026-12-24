import { REQUEST_SUBJECTS, REQUEST_WISHES } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { emailAddress, language, lines, REQUEST_LIMITS } from './fields.ts';
import { copyAccount } from './own-account.ts';

const params = z.object({ id: z.uuid() });
const OUTCOMES = ['done', 'refused'] as const;
const nothing = z.object({});

const listed = z.object({
  id: z.uuid(),
  /** How we call it in our letters. */
  number: z.string(),
  askedAt: z.iso.datetime(),
  language: language(),
  subject: z.enum(REQUEST_SUBJECTS),
  wish: z.enum(REQUEST_WISHES),
  /** The last day for our answer. */
  answerBy: z.iso.date(),
  /** Whether we have taken two more months. */
  isExtended: z.boolean(),
  closedAt: z.iso.datetime().nullable(),
  outcome: z.enum(OUTCOMES).nullable(),
});

/** What has to be answered and by when, and nothing of who asks or about whom. */
export const listDataRequests = defineContract({
  method: 'GET',
  path: '/api/v1/staff/data-requests',
  summary: 'Lists the requests about personal data, for our team',
  query: z.object({
    /** Those that we have answered, instead of those that wait. */
    answered: z.enum(['yes']).optional(),
    /** From the answer before: goes on from there. */
    after: z.uuid().optional(),
  }),
  response: z.object({
    requests: z.array(listed).max(REQUEST_LIMITS.atOnce),
    /** Null at the end. */
    next: z.uuid().nullable(),
  }),
});

/** Whoever asks has sent it to us to read. That it was opened, and by whom, stands in the record. */
export const openDataRequest = defineContract({
  method: 'POST',
  path: '/api/v1/staff/data-requests/{id}/openings',
  summary: 'Shows our team what somebody asks about personal data',
  params,
  response: listed.extend({
    name: z.string(),
    email: emailAddress(),
    personName: z.string().nullable(),
    details: z.string(),
    /** The law gives more time only within the first month, and once. */
    canExtend: z.boolean(),
    extendedBecause: z.string().nullable(),
    answer: z.string().nullable(),
    /** The accounts whose members have died, as this request says. */
    deceased: z
      .array(
        z.object({
          member: z.uuid(),
          /** When the account may go. Null if it does not: the member has objected, or it is gone. */
          leavesAt: z.iso.datetime().nullable(),
          /** Whether the member can object no more, so that the family may have its copy. */
          canCopy: z.boolean(),
          copiedAt: z.iso.datetime().nullable(),
        }),
      )
      .max(REQUEST_LIMITS.accounts),
    /** Others that wait for an answer about the same person, by account or by name. */
    others: z.array(z.object({ id: z.uuid(), number: z.string() })).max(REQUEST_LIMITS.others),
  }),
});

export const extendDataRequest = defineContract({
  method: 'POST',
  path: '/api/v1/staff/data-requests/{id}/extension',
  summary: 'Takes two more months for a request, and tells whoever asks why',
  params,
  body: z.object({ because: lines(REQUEST_LIMITS.because) }),
  response: nothing,
});

export const answerDataRequest = defineContract({
  method: 'POST',
  path: '/api/v1/staff/data-requests/{id}/answer',
  summary: 'Answers a request for good, by letter',
  params,
  body: z.object({ outcome: z.enum(OUTCOMES), text: lines(REQUEST_LIMITS.answer) }),
  response: nothing,
});

const about = z.object({ member: z.uuid() });

export const reportDeath = defineContract({
  method: 'POST',
  path: '/api/v1/staff/data-requests/{id}/deaths',
  summary: 'Says that a member has died, as a request has proved',
  params,
  body: about,
  response: z.object({
    /** Until then the member can object. */
    leavesAt: z.iso.datetime(),
  }),
});

export const copyForHeirs = defineContract({
  method: 'POST',
  path: '/api/v1/staff/data-requests/{id}/copies',
  summary: 'Makes the copy for the family of a member who has died',
  params,
  body: about,
  response: copyAccount.response,
});

export type RequestsWish = z.output<typeof listDataRequests.query>;
export type ListedRequests = z.output<typeof listDataRequests.response>;
export type OpenedRequest = z.output<typeof openDataRequest.response>;
export type RequestAnswer = z.output<typeof answerDataRequest.body>;
