/** For what somebody of our team may open what we have about a member. */
export const OPENING_PURPOSES = ['help', 'recovery', 'request', 'report', 'authority'] as const;
export type OpeningPurpose = (typeof OPENING_PURPOSES)[number];

/** They also say in their own words why. Shorter than this says nothing. */
export const REASON_LENGTH = { min: 10, max: 200 } as const;

/** How long it stays written down what people did here: as long as the law lets anybody claim something. */
export const ACT_RECORD_YEARS = 5;

/** The same for what the system noted by itself. */
export const SYSTEM_RECORD_YEARS = 1;
