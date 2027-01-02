import { describe, expect, it } from 'vitest';
import type { Age } from './age.ts';
import { may, POLICY, type Action, type LocalAction } from './policy.ts';
import type { Role, Standing } from './standing.ts';

const HOME = 'zheravna';
const NEXT_VILLAGE = 'medven';

const standing = (age: Age, ...roles: readonly Role[]): Standing => ({
  age,
  suspended: false,
  roles,
  stewardOf: roles.includes('steward') ? [HOME] : [],
});

/** Everybody whom the table is asked about. The letters below stand in this order. */
const PEOPLE: readonly (readonly [string, Standing | undefined])[] = [
  ['a visitor', undefined],
  ['a member of unknown age', standing('unknown')],
  ['an admin of unknown age', standing('unknown', 'trusted', 'steward', 'moderator', 'admin')],
  ['a young member', standing('young')],
  ['a young trusted member', standing('young', 'trusted')],
  ['somebody young with every role', standing('young', 'trusted', 'steward', 'moderator', 'admin')],
  ['a member', standing('grown')],
  ['a trusted member', standing('grown', 'trusted')],
  ['a steward', standing('grown', 'steward')],
  ['a moderator', standing('grown', 'moderator')],
  ['a moderator who is a steward', standing('grown', 'steward', 'moderator')],
  ['an admin', standing('grown', 'admin')],
  ['an admin who is a steward', standing('grown', 'steward', 'admin')],
];

/**
 * Written by hand, once more and in another way than the policy. x: yes, everywhere. h: only in the
 * settlement of which they are a steward. e: everywhere but there. A dot: no.
 */
const EXPECTED: Readonly<Record<Action, string>> = {
  report: 'xxxxxxxxxxxxx',
  contribute: '...xxxxxxxxxx',
  keep_tree: '...xxxxxxxxxx',
  suggest_correction: '...xxxxxxxxxx',
  give_consent: '...xxxxxxxxxx',
  publish_unreviewed: '....xx.x.....',
  publish_living: '......xxxxxxx',
  be_found: '......xxxxxxx',
  be_contacted: '......xxxxxxx',
  become_steward: '......xxxxxxx',
  decide_correction: '........hxxxx',
  review_item: '.........xexe',
  see_report: '.........xexe',
  see_removal: '.........xexe',
  see_consent: '.........xexe',
  see_message: '.........xxxx',
  see_member: '.........xxxx',
  suspend_member: '.........xxxx',
  correct_age: '.........xxxx',
  give_space: '...........xx',
  recover_account: '.........xxxx',
  see_audit: '.........xxxx',
  appoint_steward: '.........xxxx',
  add_place: '.........xxxx',
  answer_request: '...........xx',
  appoint: '...........xx',
};

const LETTERS = { 'true true': 'x', 'true false': 'h', 'false true': 'e', 'false false': '.' };

describe('who may do what', () => {
  it.each(Object.keys(POLICY) as Action[])('is right for "%s", for everybody', (action) => {
    const found = PEOPLE.map(([name, who]) => {
      // The compiler asks for a settlement only where one matters. Here every action gets one.
      const at = (settlement: string) => may(who, action as LocalAction, settlement);
      return [name, LETTERS[`${at(HOME)} ${at(NEXT_VILLAGE)}`]];
    });
    const expected = PEOPLE.map(([name], index) => [name, EXPECTED[action][index]]);
    expect(found).toEqual(expected);
  });

  it('is only what a visitor may, while an account is suspended', () => {
    for (const action of Object.keys(POLICY) as LocalAction[]) {
      const suspended = { ...standing('grown', 'steward', 'admin'), suspended: true };
      expect([action, may(suspended, action, HOME)]).toEqual([
        action,
        may(undefined, action, HOME),
      ]);
    }
  });

  it('counts what is about no settlement as not at home', () => {
    expect(may(standing('grown', 'steward', 'moderator'), 'see_report', null)).toBe(true);
    expect(may(standing('grown', 'steward'), 'decide_correction', null)).toBe(false);
  });

  it('knows all settlements of a steward', () => {
    const who = { ...standing('grown', 'steward'), stewardOf: [NEXT_VILLAGE, HOME] };
    expect(may(who, 'decide_correction', HOME)).toBe(true);
    expect(may(who, 'decide_correction', NEXT_VILLAGE)).toBe(true);
    expect(may(who, 'decide_correction', 'kotel')).toBe(false);
  });

  it('asks for a settlement only where one matters', () => {
    expect(may(standing('grown', 'admin'), 'appoint')).toBe(true);
    // @ts-expect-error -- An answer without the settlement would be wrong for somebody.
    expect(may(standing('grown', 'admin'), 'see_report')).toBe(true);
  });
});
