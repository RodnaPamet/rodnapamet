import {
  COVER_REASONS,
  MOST_FILES,
  MOST_PAGES,
  MOST_READ,
  MOST_SETTLEMENTS,
  RETURN_REASONS,
  REVIEW_CHECKS,
  REVIEW_NAMES,
  REVIEW_REASONS,
} from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract, wayToFile } from './contract.ts';
import {
  mutedMoments,
  PAGES_WITH_NUMBERS,
  returnWords,
  REVIEWS_AT_ONCE,
  WAITING,
} from './fields.ts';
import {
  covered,
  decided,
  facts,
  hiddenPlaces,
  interview,
  place,
  takenDown,
  told,
} from './told.ts';

const item = z.object({ id: z.uuid() });
const file = item.extend({ file: z.uuid() });
const page = () => z.coerce.number<string>().int().min(1).max(MOST_PAGES);

/** Why somebody has to look at the item before everybody can see it. */
const reasons = z.array(z.enum(REVIEW_REASONS)).max(REVIEW_REASONS.length).readonly();

/** Since when nobody sees an item, if it is not a new one. It waits for a review as well. */
const hiddenAt = z.iso.datetime().nullable();

/** Not before this moment can everybody hear a recording. Nothing for all else. */
const notBefore = z.iso.datetime().nullable();

export const listReviews = defineContract({
  method: 'GET',
  path: '/api/v1/staff/reviews',
  summary: 'Lists the items that wait for a review by this member of our team, the longest first',
  query: z.object({
    after: z.uuid().optional(),
    /** New ones, if it is not said. The others are those that nobody sees any more. */
    which: z.enum(WAITING).optional(),
  }),
  response: z.object({
    items: z
      .array(
        z.object({
          ...{ id: z.uuid(), kind: facts.kind, title: z.string().nullable() },
          sentAt: z.iso.datetime(),
          places: z.array(place).max(MOST_SETTLEMENTS),
          ...{ reasons, notBefore, hiddenAt },
          /** Until when somebody has taken it. Nobody else can take it before that. */
          taken: z.object({ until: z.iso.datetime(), isYours: z.boolean() }).nullable(),
        }),
      )
      .max(REVIEWS_AT_ONCE),
    next: z.uuid().nullable(),
  }),
});

export const takeReview = defineContract({
  method: 'POST',
  path: '/api/v1/staff/reviews/{id}/taking',
  summary: 'Takes an item for some hours to review it, or keeps it for some more',
  params: item,
  response: z.object({ until: z.iso.datetime() }),
});

export const giveBackReview = defineContract({
  method: 'DELETE',
  path: '/api/v1/staff/reviews/{id}/taking',
  summary: 'Leaves an item that one has taken to somebody else',
  params: item,
  response: z.object({}),
});

export const openReview = defineContract({
  method: 'GET',
  path: '/api/v1/staff/reviews/{id}',
  summary: 'All that has been told of an item that one has taken, and what has to be looked at',
  params: item,
  response: z.object({
    until: z.iso.datetime(),
    sentAt: z.iso.datetime(),
    ...{ reasons, notBefore, hiddenAt },
    /** Why one of us has taken it down. Whoever did can put it back, but somebody else has to remove it. */
    takedown: z.object({ ...takenDown, isYours: z.boolean() }).nullable(),
    /** What has to be looked at before everybody can see it. */
    checks: z.array(z.enum(REVIEW_CHECKS)).max(REVIEW_CHECKS.length).readonly(),
    /** Whoever has brought it, for those who may look them up. */
    member: z.uuid().nullable(),
    /** Whoever has brought it has left us, so it cannot be sent back to anybody. */
    hasLeft: z.boolean(),
    /** Whether it is from somebody else, who has given it to the contributor, and whether they still agree. */
    given: z.object({ isAgreed: z.boolean() }).nullable(),
    ...told,
    interview: interview.nullable(),
    covered,
    /** Our programs are still at one of its files, so nobody can publish it yet. */
    isInWork: z.boolean(),
    /** Where somebody's personal number is written. The text of the page does not say it, but the picture shows it. */
    numbers: z
      .array(z.object({ file: z.uuid(), page: z.int().min(1).max(MOST_PAGES) }))
      .max(PAGES_WITH_NUMBERS)
      .readonly(),
    /** What we have decided about it before, the latest first. */
    decisions: z.array(decided).max(REVIEWS_AT_ONCE).readonly(),
  }),
});

export const showReviewedFile = defineContract({
  method: 'GET',
  path: '/api/v1/staff/reviews/{id}/files/{file}/views/{name}',
  summary: 'Leads to a picture or a recording of an item that one has taken, never to the original',
  params: file.extend({ name: z.enum(REVIEW_NAMES) }),
  query: z.object({ page: page().optional() }),
  response: wayToFile,
  status: 307,
});

export const readReviewedPage = defineContract({
  method: 'GET',
  path: '/api/v1/staff/reviews/{id}/files/{file}/pages/{page}',
  summary: 'Gives what is written on a page of an item that one has taken, or said in ten minutes',
  params: file.extend({ page: page() }),
  response: z.object({
    /** Null if nobody has read it. */
    text: z.string().max(MOST_READ).nullable(),
    isChecked: z.boolean(),
  }),
});

export const coverInReview = defineContract({
  method: 'POST',
  path: '/api/v1/staff/reviews/{id}/covers',
  summary: 'Covers places in the pictures of an item that one has taken, or mutes moments in it',
  params: item,
  body: z.object({
    /** They come on top of what is covered already. */
    hidden: z
      .array(z.object({ file: z.uuid(), places: hiddenPlaces }))
      .max(MOST_FILES)
      .readonly(),
    muted: z
      .array(z.object({ file: z.uuid(), moments: mutedMoments() }))
      .max(MOST_FILES)
      .readonly(),
    /** The contributor reads it. */
    reason: z.enum(COVER_REASONS),
  }),
  response: z.object({}),
});

export const decideReview = defineContract({
  method: 'POST',
  path: '/api/v1/staff/reviews/{id}/decision',
  summary: 'Publishes an item that one has taken, sends it back to its contributor or removes it',
  params: item,
  body: z.discriminatedUnion('decision', [
    z.object({
      decision: z.literal('publish'),
      /** What one has looked at. */
      checked: z.array(z.enum(REVIEW_CHECKS)).max(REVIEW_CHECKS.length),
    }),
    z.object({
      decision: z.literal('send_back'),
      reasons: z.array(z.enum(RETURN_REASONS)).min(1).max(RETURN_REASONS.length),
      /** The contributor reads them. */
      words: returnWords().nullable(),
    }),
    /** For good, and only what another one of us has taken down. */
    z.object({ decision: z.literal('remove') }),
  ]),
  response: z.object({}),
});

export type CoverWish = z.output<(typeof coverInReview)['body']>;
export type ReviewDecision = z.output<(typeof decideReview)['body']>;
export type ReviewQueue = z.output<(typeof listReviews)['response']>;
export type ReviewsWish = z.output<(typeof listReviews)['query']>;
export type OpenedReview = z.output<(typeof openReview)['response']>;
export type ReviewedPage = z.output<(typeof readReviewedPage)['response']>;
