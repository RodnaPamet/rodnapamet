import { EXPLANATION_LENGTH } from '@rodnapamet/domain';
import { z } from 'zod';
import { defineContract } from './contract.ts';
import { lines } from './fields.ts';

/**
 * For what may be evidence of a crime against the life or the safety of somebody. It is gone for everybody at once, also
 * for our team and for whoever has brought it, and is kept where only the police can get it from us.
 */
export const sealItem = defineContract({
  method: 'POST',
  path: '/api/v1/staff/seals',
  summary: 'Takes an item away from everybody and keeps it for the police, for our team',
  body: z.object({
    item: z.uuid(),
    /** What one saw, for whoever talks to the police. Nobody else reads it. */
    explanation: lines(EXPLANATION_LENGTH.max).min(EXPLANATION_LENGTH.min),
    /** Nobody can undo it. */
    isSure: z.literal(true),
  }),
  response: z.object({}),
});

export type SealWish = z.output<typeof sealItem.body>;
