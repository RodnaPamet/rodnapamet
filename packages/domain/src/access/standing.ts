import { ageOf, type Age, type Day, type KnownAge } from './age.ts';

/** What our team can give a member beyond what every member has. */
export const ROLES = ['trusted', 'steward', 'moderator', 'admin'] as const;
export type Role = (typeof ROLES)[number];

/** Those who see what a member has shown only to our team. */
export const STAFF: readonly Role[] = ['moderator', 'admin'];

/** One role that a member was given. */
export interface Grant {
  readonly role: Role;
  /** For which settlement. Only a steward has one. */
  readonly settlement: string | null;
  /** Whether the app that now makes the codes for the second step was there before the role. */
  readonly hadApp: boolean;
}

/** All that has to be known about somebody who has signed in, to say what they may do. */
export interface Facts {
  /** Nothing until they have told us their age. */
  readonly profile: KnownAge | null;
  readonly grants: readonly Grant[];
  /** Whether they showed two things when they signed in, and not only a password. */
  readonly bothSteps: boolean;
  /** Whether our team has closed their account for some time. */
  readonly suspended: boolean;
}

/** What counts now. */
export interface Standing {
  readonly age: Age;
  readonly suspended: boolean;
  readonly roles: readonly Role[];
  /** The settlements of which they are a steward. */
  readonly stewardOf: readonly string[];
}

/**
 * The roles of our team count only for whoever has shown both steps with the app that they had when they
 * got the role. A thief who puts an app of their own into a stolen account therefore gets no power with it.
 */
export function standingOf(facts: Facts, today: Day): Standing {
  const { profile, grants, bothSteps, suspended } = facts;
  const now = grants.filter(({ role, hadApp }) => (bothSteps && hadApp) || !STAFF.includes(role));
  return {
    age: ageOf(profile, today),
    suspended,
    roles: now.map(({ role }) => role),
    stewardOf: now.flatMap(({ settlement }) => settlement ?? []),
  };
}
