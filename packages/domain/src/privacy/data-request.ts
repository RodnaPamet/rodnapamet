import type { Day } from '../access/age.ts';
import { monthsAfter } from '../access/months.ts';

/** Whose data a request is about: of whoever asks, of somebody who has died, or of somebody they act for. */
export const REQUEST_SUBJECTS = ['self', 'deceased', 'represented'] as const;
export type RequestSubject = (typeof REQUEST_SUBJECTS)[number];

/** What people without an account can want from us. Whoever has one does all of it in there. */
export const REQUEST_WISHES = ['copy', 'correction', 'deletion', 'stop'] as const;
export type RequestWish = (typeof REQUEST_WISHES)[number];

/** For how long the link works that says that an address belongs to whoever asks. */
export const REQUEST_LINK_DAYS = 7;

/** Until then somebody can complain about our answer (ЗЗЛД, чл. 38), and we have to show what it was. */
export const REQUEST_RECORD_YEARS = 2;

/** GDPR, art. 12(3): a month for the answer, and two more if we say in the first why we need them. */
const MONTHS = { usual: 1, longest: 3 } as const;

/** The last day for an answer to what somebody asked on this day. */
export const answerBy = (asked: Day, time: keyof typeof MONTHS = 'usual'): Day =>
  monthsAfter(asked, MONTHS[time]);

/** How we call a request in letters, such as "3F2A-91BC". It is short enough to say on the telephone. */
export const requestNumber = (id: string): string =>
  `${id.slice(0, 4)}-${id.slice(4, 8)}`.toUpperCase();
