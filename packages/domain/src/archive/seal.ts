import { monthsAfter } from '../access/months.ts';
import type { Day } from '../access/age.ts';

/**
 * How long we keep what may be evidence of a crime. The police have to ask for it in that time, and nobody else ever
 * sees it.
 */
const SEAL_MONTHS = 12;

/** The last day on which something that was sealed on this day is still there. */
export const sealedUntil = (day: Day): Day => monthsAfter(day, SEAL_MONTHS);
