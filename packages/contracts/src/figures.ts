import { z } from 'zod';
import { defineContract } from './contract.ts';

/** For everybody, and for whoever compares archives. */
export const listFigures = defineContract({
  method: 'GET',
  path: '/api/v1/figures',
  summary:
    'How often we have hidden, answered and removed something, in each of the last years that are over',
  response: z.object({
    /** The latest first. Before the first year is over there are none. */
    years: z
      .array(
        z.object({
          year: z.int(),
          /** By the name of each figure, such as "report.alive". What is not here has not happened in that year. */
          figures: z.record(z.string(), z.int().min(1)),
        }),
      )
      .max(10),
  }),
});

export type Figures = z.output<typeof listFigures.response>;
