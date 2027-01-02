import { DEATH_PROOFS, MENTION_ROLES } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { DEATHS_AT_ONCE } from './fields.ts';
import { facts } from './told.ts';

const params = z.object({ id: z.uuid() });
const doubtful = z.object({
  /** Of this person in this item. */
  id: z.uuid(),
  role: z.enum(MENTION_ROLES),
  item: z.object({ id: z.uuid(), kind: facts.kind, title: z.string().nullable() }),
});

/** Who they are stands only in the answer of openDeath: they may be alive. */
export const listDeaths = defineContract({
  method: 'GET',
  path: '/api/v1/staff/deaths',
  summary:
    'Lists the people in published items who have died, as the contributor says and nobody else yet, for our team',
  query: z.object({ after: z.uuid().optional() }),
  response: z.object({
    deaths: z.array(doubtful).max(DEATHS_AT_ONCE),
    /** Null at the end. */
    next: z.uuid().nullable(),
  }),
});

/** That it was opened, and by whom, stands in the record. */
export const openDeath = defineContract({
  method: 'POST',
  path: '/api/v1/staff/deaths/{id}/openings',
  summary: 'Shows our team who in an item has died, as its contributor says',
  params,
  response: doubtful.extend({
    name: z.string(),
    bornIn: z.int().nullable(),
    diedIn: z.int().nullable(),
  }),
});

/** From then on everybody can read the name. A report that they are alive makes it doubtful again. */
export const confirmDeath = defineContract({
  method: 'POST',
  path: '/api/v1/staff/deaths/{id}/confirmation',
  summary: 'Confirms that somebody in an item has died, for our team',
  params,
  body: z.object({ knownFrom: z.enum(DEATH_PROOFS) }),
  response: z.object({}),
});

export type Deaths = z.output<typeof listDeaths.response>;
export type DeathsWish = z.output<(typeof listDeaths)['query']>;
export type OpenedDeath = z.output<typeof openDeath.response>;
export type DeathConfirmation = z.output<typeof confirmDeath.body>;
