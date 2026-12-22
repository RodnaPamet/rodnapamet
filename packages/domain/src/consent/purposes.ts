/** For what somebody can give their consent. Each of them is asked for alone, never two at once. */
export const PURPOSES = ['findable', 'recording', 'photo', 'news', 'analytics'] as const;

export type Purpose = (typeof PURPOSES)[number];

/** For how long after its end we can prove a consent. */
export const CONSENT_RECORD_YEARS = 5;

/** Consent for a recording or a photo is about this one, and says nothing about the next. */
export const isAboutThing = (purpose: Purpose): purpose is 'recording' | 'photo' =>
  purpose === 'recording' || purpose === 'photo';
