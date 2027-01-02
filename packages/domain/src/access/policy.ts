import { GROWN_UP, YOUNGEST } from './age.ts';
import type { Role, Standing } from './standing.ts';

/**
 * Where a role lets somebody do a thing: anywhere, only in the settlements of which they are a steward,
 * or anywhere but there. The last is for what is about people whom a steward may know.
 */
export type Reach = 'anywhere' | 'at_home' | 'elsewhere';

/** From how old on, and who. Whoever is not named may not do it. */
export type Rule = { readonly age: number } & Readonly<
  Partial<Record<Role | 'member' | 'visitor', Reach>>
>;

const TEAM = { age: GROWN_UP, moderator: 'anywhere', admin: 'anywhere' } as const;
const TEAM_ELSEWHERE = { age: GROWN_UP, moderator: 'elsewhere', admin: 'elsewhere' } as const;

/**
 * Who may do what. docs/access.md shows it as a table for people. Two things are decided in other places:
 * whether something is somebody's own, by the policies of the tables in the database, and what they see
 * of living people, by the visibility function.
 */
export const POLICY = {
  report: { age: 0, visitor: 'anywhere' },

  contribute: { age: YOUNGEST, member: 'anywhere' },
  keep_tree: { age: YOUNGEST, member: 'anywhere' },
  suggest_correction: { age: YOUNGEST, member: 'anywhere' },
  // The law lets nobody younger agree to what a site does with their data: ЗЗЛД, чл. 25в.
  give_consent: { age: YOUNGEST, member: 'anywhere' },
  publish_unreviewed: { age: YOUNGEST, trusted: 'anywhere' },

  publish_living: { age: GROWN_UP, member: 'anywhere' },
  be_found: { age: GROWN_UP, member: 'anywhere' },
  be_contacted: { age: GROWN_UP, member: 'anywhere' },
  become_steward: { age: GROWN_UP, member: 'anywhere' },

  decide_correction: { ...TEAM, steward: 'at_home' },
  review_item: TEAM_ELSEWHERE,
  see_report: TEAM_ELSEWHERE,
  see_removal: TEAM_ELSEWHERE,
  see_consent: TEAM_ELSEWHERE,
  see_message: TEAM,
  see_member: TEAM,
  suspend_member: TEAM,
  correct_age: TEAM,
  recover_account: TEAM,
  see_audit: TEAM,
  appoint_steward: TEAM,
  add_place: TEAM,

  answer_request: { age: GROWN_UP, admin: 'anywhere' },
  give_space: { age: GROWN_UP, admin: 'anywhere' },
  appoint: { age: GROWN_UP, admin: 'anywhere' },
} as const satisfies Readonly<Record<string, Rule>>;

export type Action = keyof typeof POLICY;

type ReachIn<A extends Action> = Exclude<(typeof POLICY)[A][keyof (typeof POLICY)[A]], number>;

/** Those for which it matters which settlement they are about. */
export type LocalAction = {
  [A in Action]: ReachIn<A> extends 'anywhere' ? never : A;
}[Action];

/**
 * Whether somebody may do this. A visitor has no standing. Whoever is suspended may do what a visitor may,
 * and no more. For some actions it matters which settlement
 * they are about, so nobody can leave it out: it is null if the thing is about none.
 */
export function may(who: Standing | undefined, action: Exclude<Action, LocalAction>): boolean;
export function may(who: Standing | undefined, action: LocalAction, home: string | null): boolean;
export function may(who: Standing | undefined, action: Action, home: string | null = null) {
  const rule: Rule = POLICY[action];
  if (rule.visitor) return true;
  if (!who || who.suspended || !isOldEnough(who, rule)) return false;
  const here: Reach = who.stewardOf.some((own) => own === home) ? 'at_home' : 'elsewhere';
  return (['member', ...who.roles] as const).some(
    (role) => rule[role] === 'anywhere' || rule[role] === here,
  );
}

const isOldEnough = ({ age }: Standing, rule: Rule) =>
  age === 'grown' || (age === 'young' && rule.age < GROWN_UP);
