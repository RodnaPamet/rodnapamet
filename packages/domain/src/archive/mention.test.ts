import { describe, expect, it } from 'vitest';

import { VISITOR, type Viewer } from '../privacy/viewer.ts';
import { redactMentions } from '../visibility/redact.ts';
import { isGone, isTooOldToLive, wrongOfYears, type Mention } from './mention.ts';

const TODAY = '2026-12-25';
const NEW = { earliest: '1980-01-01', latest: '1980-12-31' };

const GANA: Mention = {
  id: 'one',
  role: 'shown',
  name: 'баба Гана',
  declared: 'deceased',
  declaredBy: 'ana',
  confirmedBy: 'boyan',
  bornIn: null,
  diedIn: null,
  position: null,
};

describe('the years of somebody', () => {
  const wrongOf = (years: Partial<Mention>) => wrongOfYears({ ...GANA, ...years }, TODAY);

  it('need not be known', () => {
    expect(wrongOf({})).toEqual([]);
    expect(wrongOf({ declared: 'living' })).toEqual([]);
  });

  it('are not still to come, and nobody dies before they are born', () => {
    expect(wrongOf({ bornIn: 1890, diedIn: 1890 })).toEqual([]);
    expect(wrongOf({ bornIn: 2026, diedIn: 2026 })).toEqual([]);
    expect(wrongOf({ bornIn: 2027 })).toEqual(['bornIn']);
    expect(wrongOf({ diedIn: 2027 })).toEqual(['diedIn']);
    expect(wrongOf({ bornIn: 1890, diedIn: 1889 })).toEqual(['diedIn']);
  });

  it('whoever has a year of death has died', () => {
    expect(wrongOf({ diedIn: 1950, declared: 'living' })).toEqual(['declared']);
    expect(wrongOf({ diedIn: 1950, declared: 'unknown' })).toEqual(['declared']);
  });
});

describe('who has certainly died because of their age', () => {
  it('is known from the year of birth', () => {
    expect(isTooOldToLive({ bornIn: 1915 }, NEW, TODAY)).toBe(true);
    expect(isTooOldToLive({ bornIn: 1916 }, NEW, TODAY)).toBe(false);
  });

  it('is known from the day on which the item was made at the latest', () => {
    expect(isTooOldToLive({ bornIn: null }, { latest: '1916-12-24' }, TODAY)).toBe(true);
    expect(isTooOldToLive({ bornIn: null }, { latest: '1916-12-25' }, TODAY)).toBe(false);
    expect(isTooOldToLive({ bornIn: null }, { earliest: '1800-01-01' }, TODAY)).toBe(false);
  });

  it('is not known from an old item if they were born later than it', () => {
    expect(isTooOldToLive({ bornIn: 1950 }, { latest: '1900-12-31' }, TODAY)).toBe(false);
  });
});

describe('whose name everybody can read', () => {
  it.each([
    ['a second member says that they have died', {}, true],
    ['nobody says so but the contributor', { confirmedBy: null }, false],
    ['the contributor says it twice', { confirmedBy: 'ana' }, false],
    ['they live', { declared: 'living' }, false],
    ['nobody knows whether they live', { declared: 'unknown' }, false],
    ['they were born too long ago', { declared: 'unknown', confirmedBy: null, bornIn: 1900 }, true],
  ] as const)('%s', (_, facts, isShown) => {
    expect(isGone({ ...GANA, ...facts }, NEW, TODAY)).toBe(isShown);
  });
});

describe('the people whom a viewer reads about', () => {
  const item = { contributor: 'ana', when: NEW };
  const PETAR: Mention = {
    ...GANA,
    id: 'two',
    name: 'Петър',
    declared: 'living',
    confirmedBy: null,
    bornIn: 1975,
    position: { x: 120, y: 400 },
  };

  it('are only the dead, and nothing tells of the others', () => {
    const gana = { id: 'one', role: 'shown', name: 'баба Гана' };
    for (const viewer of [VISITOR, { kind: 'member', id: 'boyan' } as const]) {
      expect(redactMentions(viewer, item, [GANA, PETAR], TODAY)).toEqual([gana]);
      expect(redactMentions(viewer, item, [PETAR], TODAY)).toEqual([]);
    }
    const forAll = { contributor: null, when: NEW };
    for (const viewer of [VISITOR, { kind: 'member', id: 'ana' } as const])
      expect(redactMentions(viewer, forAll, [GANA, PETAR], TODAY)).toEqual([gana]);
  });

  it('are all of them for whoever has written them down, and nobody learns who else has', () => {
    const shown = redactMentions({ kind: 'member', id: 'ana' }, item, [GANA, PETAR], TODAY);
    expect(shown).toEqual([
      { id: 'one', role: 'shown', name: 'баба Гана', declared: 'deceased' },
      {
        id: 'two',
        role: 'shown',
        name: 'Петър',
        declared: 'living',
        bornIn: 1975,
        position: { x: 120, y: 400 },
      },
    ]);
  });

  it('are all of them for the one of us who looks at the item, and for nobody else of us', () => {
    const looked = { ...item, reviewer: 'vera' };
    const seenBy = (id: string) =>
      redactMentions({ kind: 'member', id }, looked, [GANA, PETAR], TODAY).map(({ name }) => name);
    expect(seenBy('vera')).toEqual(['баба Гана', 'Петър']);
    expect(seenBy('ana')).toEqual(['баба Гана', 'Петър']);
    expect(seenBy('boyan')).toEqual(['баба Гана']);
    expect(redactMentions(VISITOR, looked, [PETAR], TODAY)).toEqual([]);
  });

  it('are marked for whoever has written them down if nobody else has said yet that they have died', () => {
    const [waits, old] = [
      { ...GANA, confirmedBy: null },
      { ...GANA, confirmedBy: null, bornIn: 1890 },
    ];
    const seen = (viewer: Viewer) =>
      redactMentions(viewer, item, [waits, old, GANA, PETAR], TODAY).map(
        ({ isDoubtful }) => isDoubtful,
      );
    expect(seen({ kind: 'member', id: 'ana' })).toEqual([true, undefined, undefined, undefined]);
    expect(seen(VISITOR)).toEqual([undefined, undefined]);
  });

  it('have their years and their place in the recording', () => {
    const old = { ...GANA, bornIn: 1890, diedIn: 1970, position: { second: 95 } };
    expect(redactMentions(VISITOR, item, [old], TODAY)).toEqual([
      {
        id: 'one',
        role: 'shown',
        name: 'баба Гана',
        bornIn: 1890,
        diedIn: 1970,
        position: { second: 95 },
      },
    ]);
  });
});
