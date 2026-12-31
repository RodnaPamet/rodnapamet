/**
 * For what somebody can give their consent. Each of them is asked for alone, never two at once. "lent": somebody
 * without an account gives photographs and documents to a member, who puts them into the archive for them.
 */
export const PURPOSES = ['findable', 'recording', 'photo', 'news', 'analytics', 'lent'] as const;

export type Purpose = (typeof PURPOSES)[number];

/** By a tap on a page or in the app, aloud, or on paper. */
export const CONSENT_WAYS = ['tap', 'spoken', 'signed'] as const;

export type ConsentGiven = (typeof CONSENT_WAYS)[number];

/** For how long after its end we can prove a consent. */
export const CONSENT_RECORD_YEARS = 5;

/** Consent for a recording or a photo is about this one, and says nothing about the next. */
export const isAboutThing = (purpose: Purpose): purpose is 'recording' | 'photo' =>
  purpose === 'recording' || purpose === 'photo';
