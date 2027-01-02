import {
  DEATH_PROOFS,
  MENTIONED_NAME,
  MOST_RECOGNISED,
  POSITIONS,
  RECOGNISED_FROM,
} from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { line, RECOGNITIONS_AT_ONCE, year } from './fields.ts';
import { facts } from './told.ts';

/*
 * "Who is second from the left?" A member says who somebody in the picture of somebody else was. Whoever has brought
 * the picture reads it first, then our team, and only then everybody. It is only for people who have died: who is alive
 * decides about their own name.
 */

const ofItem = z.object({ id: z.uuid() });
const one = z.object({ id: z.uuid() });
const after = z.object({ after: z.uuid().optional() });
/** Null at the end. */
const next = z.uuid().nullable();

/** In thousandths of the width and height of the first picture. */
const spot = { x: z.int().min(0).max(POSITIONS), y: z.int().min(0).max(POSITIONS) };
const item = z.object({ id: z.uuid(), kind: facts.kind, title: z.string().nullable() });

const recognised = z.object({
  id: z.uuid(),
  name: z.string(),
  bornIn: z.int().nullable(),
  diedIn: z.int().nullable(),
  ...spot,
  knownFrom: z.enum(RECOGNISED_FROM),
});

export const recogniseSomebody = defineContract({
  method: 'POST',
  path: '/api/v1/archive/items/{id}/recognitions',
  summary: 'Says who somebody was whom everybody can see in the first picture of an item',
  params: ofItem,
  body: z.object({
    /** From whoever asks, so that the same words sent twice are kept once. */
    id: z.uuid(),
    name: line(MENTIONED_NAME.max).min(MENTIONED_NAME.min),
    bornIn: year().nullable(),
    diedIn: year().nullable(),
    ...spot,
    knownFrom: z.enum(RECOGNISED_FROM),
  }),
  response: z.object({}),
  status: 201,
});

export const listOwnRecognitions = defineContract({
  method: 'GET',
  path: '/api/v1/archive/items/{id}/recognitions',
  summary: 'Lists whom the member has recognised in an item, as long as nobody has decided',
  params: ofItem,
  response: z.object({ recognitions: z.array(recognised).max(MOST_RECOGNISED.inItem) }),
});

export const takeRecognitionBack = defineContract({
  method: 'DELETE',
  path: '/api/v1/archive/items/{id}/recognitions/{recognition}',
  summary: 'Takes back whom the member has recognised in an item, before it is decided',
  params: z.object({ id: z.uuid(), recognition: z.uuid() }),
  response: z.object({}),
});

export const listRecognitions = defineContract({
  method: 'GET',
  path: '/api/v1/account/recognitions',
  summary:
    'Lists whom others have recognised in the pictures of the member, who has not answered yet',
  query: after,
  response: z.object({
    recognitions: z.array(recognised.extend({ item })).max(RECOGNITIONS_AT_ONCE),
    next,
  }),
});

/** What is right goes on to our team. Of what is not right nothing stays. */
export const answerRecognition = defineContract({
  method: 'POST',
  path: '/api/v1/account/recognitions/{id}/answer',
  summary: 'Says whether somebody has recognised the right person in a picture of the member',
  params: one,
  body: z.object({ isRight: z.boolean() }),
  response: z.object({}),
});

/** Who they are stands only in the answer of openRecognition: they may be alive. */
export const listRecognitionsToDecide = defineContract({
  method: 'GET',
  path: '/api/v1/staff/recognitions',
  summary: 'Lists the recognised people in published items about whom our team decides',
  query: after,
  response: z.object({
    recognitions: z
      .array(
        z.object({
          id: z.uuid(),
          item,
          /** Otherwise whoever has brought the item has not answered in time, or is no member any more. */
          isAgreed: z.boolean(),
        }),
      )
      .max(RECOGNITIONS_AT_ONCE),
    next,
  }),
});

/** That it was opened, and by whom, stands in the record. */
export const openRecognition = defineContract({
  method: 'POST',
  path: '/api/v1/staff/recognitions/{id}/openings',
  summary: 'Shows our team whom a member has recognised in an item',
  params: one,
  response: recognised.extend({ item, isAgreed: z.boolean() }),
});

/** Whom our team confirms, everybody can read from then on. Of what it declines nothing stays. */
export const decideRecognition = defineContract({
  method: 'POST',
  path: '/api/v1/staff/recognitions/{id}/decision',
  summary: 'Decides whether the name of a recognised person goes into the item, for our team',
  params: one,
  body: z.discriminatedUnion('isConfirmed', [
    z.object({ isConfirmed: z.literal(true), knownFrom: z.enum(DEATH_PROOFS) }),
    z.object({ isConfirmed: z.literal(false) }),
  ]),
  response: z.object({}),
});

export type RecognitionWish = z.output<typeof recogniseSomebody.body>;
export type OwnRecognitions = z.output<typeof listOwnRecognitions.response>;
export type Recognitions = z.output<typeof listRecognitions.response>;
export type RecognitionsWish = z.output<(typeof listRecognitions)['query']>;
export type RecognitionsToDecide = z.output<typeof listRecognitionsToDecide.response>;
export type OpenedRecognition = z.output<typeof openRecognition.response>;
export type RecognitionDecision = z.output<typeof decideRecognition.body>;
