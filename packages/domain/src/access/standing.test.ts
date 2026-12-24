import { describe, expect, it } from 'vitest';
import { standingOf, type Facts, type Grant, type Role } from './standing.ts';

const TODAY = '2026-12-22';
const grant = (role: Role, change: Partial<Grant> = {}): Grant => ({
  role,
  settlement: null,
  hadApp: true,
  ...change,
});
const facts = (change: Partial<Facts>): Facts => ({
  profile: { grownUpOn: null },
  grants: [],
  bothSteps: true,
  suspended: false,
  ...change,
});

describe('what counts of what we know about a member', () => {
  it.skip('is their age and nothing more for most of them', () => {
    const nothingMore = { age: 'grown', suspended: false, roles: [], stewardOf: [] };
    expect(standingOf(facts({}), TODAY)).toEqual(nothingMore);
    expect(standingOf(facts({ profile: null }), TODAY).age).toBe('unknown');
    expect(standingOf(facts({ profile: { grownUpOn: '2027-01-01' } }), TODAY).age).toBe('young');
  });

  it('is also whether they are suspended', () => {
    expect(standingOf(facts({ suspended: true }), TODAY).suspended).toBe(true);
  });

  it('is every role, and the settlements of a steward', () => {
    const grants = [
      grant('trusted'),
      grant('steward', { settlement: 'zheravna' }),
      grant('steward', { settlement: 'medven' }),
      grant('admin'),
    ];
    expect(standingOf(facts({ grants }), TODAY)).toMatchObject({
      roles: ['trusted', 'steward', 'steward', 'admin'],
      stewardOf: ['zheravna', 'medven'],
    });
  });

  it.each([
    ['only a password was shown', { bothSteps: false }, true],
    ['the app is newer than the role', { bothSteps: true }, false],
    ['both', { bothSteps: false }, false],
  ])('leaves out the roles of our team when %s', (_, change, hadApp) => {
    const grants = [
      grant('trusted', { hadApp }),
      grant('steward', { settlement: 'medven', hadApp }),
      grant('moderator', { hadApp }),
      grant('admin', { hadApp }),
    ];
    expect(standingOf(facts({ ...change, grants }), TODAY)).toMatchObject({
      roles: ['trusted', 'steward'],
      stewardOf: ['medven'],
    });
  });
});
