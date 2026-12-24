/** What a suspended member has broken: the law or the rules of the site. */
export const SUSPENSION_GROUNDS = ['law', 'rules'] as const;
export type SuspensionGround = (typeof SUSPENSION_GROUNDS)[number];

/** How our team came to know of it: somebody reported it, or the team saw it. */
export const SUSPENSION_CAUSES = ['report', 'team'] as const;
export type SuspensionCause = (typeof SUSPENSION_CAUSES)[number];

/** The member reads why, so it has to say something. */
export const EXPLANATION_LENGTH = { min: 20, max: 2000 } as const;

/** For how long, if the end is known. Otherwise it lasts until our team ends it. */
export const SUSPENSION_DAYS = { min: 1, max: 365 } as const;

/** For how many months after a decision the member may ask us to look at it again. */
export const OBJECTION_MONTHS = 6;
