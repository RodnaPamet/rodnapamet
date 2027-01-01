import { REPORT_OUTCOMES } from '@rodnapamet/domain';
import { z } from 'zod';

/** What we have answered to a report. Whoever reported reads it, and our team. */
export const answered = z.object({
  answeredAt: z.iso.datetime(),
  outcome: z.enum(REPORT_OUTCOMES),
  text: z.string(),
});

/** What whoever reported says to our first answer. */
export const objected = z.object({ objectedAt: z.iso.datetime(), text: z.string() });
