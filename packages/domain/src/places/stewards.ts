/** Why somebody wants to look after a place, in their own words. Our team decides by it. */
export const STEWARD_WHY_LENGTH = { min: 20, max: 500 } as const;

/** The name that the page of the place shows, if its steward wants one there. */
export const SHOWN_NAME_LENGTH = { min: 2, max: 100 } as const;

/** So many applications of one member can wait at the same time. */
export const MOST_WAITING_APPLICATIONS = 3;

export const APPLICATION_STATES = ['waiting', 'accepted', 'declined'] as const;
export type ApplicationState = (typeof APPLICATION_STATES)[number];
