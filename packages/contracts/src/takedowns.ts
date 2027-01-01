import { EXPLANATION_LENGTH } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { ITEMS_AT_ONCE, lines } from './fields.ts';
import { facts, takenDown } from './told.ts';

/** Nobody sees the item from then on. Whoever has brought it gets everything that stands here as our reasons. */
export const takeDownItem = defineContract({
  method: 'POST',
  path: '/api/v1/staff/takedowns',
  summary: 'Takes an item down from the archive and tells its contributor why, for our team',
  body: z.object({
    item: z.uuid(),
    ...{ ground: takenDown.ground, cause: takenDown.cause },
    /** What is wrong with it, and which law or rule it breaks. */
    explanation: lines(EXPLANATION_LENGTH.max).min(EXPLANATION_LENGTH.min),
  }),
  response: z.object({}),
});

export const listTakedowns = defineContract({
  method: 'GET',
  path: '/api/v1/account/takedowns',
  summary:
    'What we have taken down of all that the member has brought, and why, the last one first',
  response: z.object({
    takedowns: z
      .array(
        z.object({
          ...{ item: z.uuid(), kind: facts.kind, sentAt: z.iso.datetime(), ...takenDown },
          /** Nothing is left of an item that we have removed, neither its title. */
          title: z.string().nullable(),
          /** Null as long as we can still put it back. */
          removedAt: z.iso.datetime().nullable(),
        }),
      )
      .max(ITEMS_AT_ONCE)
      .readonly(),
  }),
});

export type TakedownWish = z.output<typeof takeDownItem.body>;
export type Takedowns = z.output<(typeof listTakedowns)['response']>;
