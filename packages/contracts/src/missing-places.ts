import {
  CORRECTION_STATES,
  FACT_SOURCE_LENGTH,
  HISTORY_LENGTH,
  MISSING_STATUSES,
  SETTLEMENT_KINDS,
  SETTLEMENT_STATUSES,
} from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { line, lines, MISSING_AT_ONCE, reason } from './fields.ts';

const settlement = () => z.string().regex(/^[1-9]\d{0,8}$/u);
const point = () => z.object({ latitude: z.number(), longitude: z.number() });

const place = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(SETTLEMENT_KINDS),
  /** Many places have the same name. */
  municipality: z.string().nullable(),
});

/** What a member tells of the place. */
const told = z.object({
  id: z.uuid(),
  name: z.string(),
  kind: z.enum(SETTLEMENT_KINDS),
  status: z.enum(MISSING_STATUSES),
  near: place,
  sentAt: z.iso.datetime(),
});

export const tellOfMissingPlace = defineContract({
  method: 'POST',
  path: '/api/v1/missing-places',
  summary: 'Tells our team of a town, village or quarter that the site does not have',
  body: z.object({
    name: line(100).min(1),
    kind: z.enum(SETTLEMENT_KINDS),
    /** One that still exists needs a point, or nobody finds it. */
    status: z.enum(MISSING_STATUSES),
    /** The nearest place that the site has. The municipality of that one becomes its own. */
    near: settlement(),
    point: point().nullable(),
    history: lines(HISTORY_LENGTH.max).min(HISTORY_LENGTH.min).nullable(),
    /** From where the member knows it. */
    source: line(FACT_SOURCE_LENGTH.max).min(FACT_SOURCE_LENGTH.min),
  }),
  response: z.object({}),
});

export const listOwnMissingPlaces = defineContract({
  method: 'GET',
  path: '/api/v1/account/missing-places',
  summary:
    'Lists the places that this member told us of, the latest first, and what became of them',
  response: z.object({
    places: z
      .array(
        told.extend({
          state: z.enum(CORRECTION_STATES),
          decidedAt: z.iso.datetime().nullable(),
          /** Why we did not add it. */
          reason: z.string().nullable(),
          /** Its page, since we added it. */
          became: place.nullable(),
        }),
      )
      .max(MISSING_AT_ONCE),
  }),
});

export const listMissingPlaces = defineContract({
  method: 'GET',
  path: '/api/v1/staff/missing-places',
  summary: 'Lists for our team the places that members miss, the oldest first',
  query: z.object({ after: z.uuid().optional() }),
  response: z.object({
    places: z
      .array(
        told.extend({
          member: z.uuid(),
          point: point().nullable(),
          history: z.string().nullable(),
          source: z.string(),
          /** Those with a similar name, because it can be one of them. */
          alike: z.array(place.extend({ status: z.enum(SETTLEMENT_STATUSES) })),
        }),
      )
      .max(MISSING_AT_ONCE),
    /** The last of these, where more follow. Null at the end. */
    next: z.uuid().nullable(),
  }),
});

/** A conflict means that somebody else was faster. */
export const decideMissingPlace = defineContract({
  method: 'POST',
  path: '/api/v1/staff/missing-places/{id}/decision',
  summary: 'Adds a place that a member misses, or declines',
  params: z.object({ id: z.uuid() }),
  body: z.discriminatedUnion('decision', [
    z.object({ decision: z.literal('accept') }),
    /** The member reads why. */
    z.object({ decision: z.literal('decline'), reason: reason() }),
  ]),
  response: z.object({
    /** The page that the place has now. Null when it was declined. */
    became: place.nullable(),
  }),
});

export type MissingPlaceWish = z.infer<(typeof tellOfMissingPlace)['body']>;
export type OwnMissingPlaces = z.infer<(typeof listOwnMissingPlaces)['response']>;
export type MissingPlacesWish = z.infer<(typeof listMissingPlaces)['query']>;
export type MissingPlaces = z.infer<(typeof listMissingPlaces)['response']>;
export type MissingPlaceDecision = z.infer<(typeof decideMissingPlace)['body']>;
export type DecidedMissingPlace = z.infer<(typeof decideMissingPlace)['response']>;
