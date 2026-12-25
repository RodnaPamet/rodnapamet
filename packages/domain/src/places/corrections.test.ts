import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  applied,
  asPlaceName,
  differences,
  MOST_OTHER_NAMES,
  withSources,
  wrongParts,
  type CorrectedPlace,
  type NameFact,
  type PlaceFacts,
} from './corrections.ts';

const FORMER: NameFact = {
  ...{ language: 'bg', name: 'Тревненци', kind: 'former' },
  ...{ since: 1880, until: 1934, source: 'geonames' },
};
const LOCAL: NameFact = {
  ...{ language: 'bg', name: 'Белицата', kind: 'local' },
  ...{ since: null, until: null, source: 'members' },
};
const HISTORY = {
  text: 'Селото е основано от три рода около извора.',
  source: 'Летопис на училището, с. 4',
};
const BELITSA: PlaceFacts = {
  ours: null,
  point: { latitude: 42.9, longitude: 25.5 },
  names: [FORMER],
  history: null,
};

const name = fc.record({
  language: fc.constantFrom('bg', 'tr'),
  name: fc.constantFrom('Едно', 'Друго', 'Трето'),
  kind: fc.constantFrom('former', 'local', 'foreign'),
  since: fc.option(fc.integer({ min: 1878, max: 1900 })),
  until: fc.option(fc.integer({ min: 1901, max: 2000 })),
  source: fc.constantFrom('geonames', 'members'),
});
const facts: fc.Arbitrary<PlaceFacts> = fc.record({
  ours: fc.option(fc.constantFrom('Охрид', 'Костур')),
  point: fc.option(
    fc.record({ latitude: fc.constantFrom(41, 42), longitude: fc.constantFrom(20, 21) }),
  ),
  names: fc.uniqueArray(name, { selector: (one) => `${one.language} ${one.name}` }),
  history: fc.option(
    fc.record({ text: fc.constantFrom('Първо', 'Второ'), source: fc.constantFrom('А', 'Б') }),
  ),
});

/** On a page the names stand in an order of their own, so here it tells nothing. */
const inOrder = (page: PlaceFacts) => ({
  ...page,
  names: page.names.toSorted((a, b) => (a.language + a.name < b.language + b.name ? -1 : 1)),
});

describe('what differs between two versions of a page', () => {
  it('is nothing between a page and itself', async () => {
    await fc.assert(
      fc.property(facts, (page) => {
        expect(differences(page, page)).toEqual({});
      }),
    );
  });

  it('leads from any version to any other, and back', async () => {
    await fc.assert(
      fc.property(facts, facts, (one, other) => {
        const there = applied(one, differences(one, other)) ?? BELITSA;
        expect(inOrder(there)).toEqual(inOrder(other));
        const back = applied(there, differences(there, one)) ?? BELITSA;
        expect(inOrder(back)).toEqual(inOrder(one));
      }),
    );
  });

  it('does not depend on the order in which a database gives the parts back', () => {
    const { language, ...rest } = FORMER;
    const turned = { ...BELITSA, names: [{ ...rest, language }] };
    expect(differences(BELITSA, turned)).toEqual({});
  });

  it('is named part by part', () => {
    const later = { ...FORMER, until: 1935 };
    expect(differences(BELITSA, { ...BELITSA, names: [later, LOCAL], history: HISTORY })).toEqual({
      names: [
        { before: FORMER, after: later },
        { before: null, after: LOCAL },
      ],
      history: { before: null, after: HISTORY },
    });
    expect(differences(BELITSA, { ...BELITSA, names: [], point: null })).toEqual({
      point: { before: BELITSA.point, after: null },
      names: [{ before: FORMER, after: null }],
    });
    const local = { ...FORMER, kind: 'local' } as const;
    expect(differences(BELITSA, { ...BELITSA, names: [local] })).toEqual({
      names: [{ before: FORMER, after: local }],
    });
    const ohrid = { ...BELITSA, ours: 'Охрид' };
    expect(differences(ohrid, { ...ohrid, ours: 'Охри' })).toEqual({
      ours: { before: 'Охрид', after: 'Охри' },
    });
  });
});

describe('changes to a page that has changed since', () => {
  it('still fit if they are about something else', () => {
    const changes = differences(BELITSA, { ...BELITSA, history: HISTORY });
    const since = { ...BELITSA, names: [LOCAL] };
    expect(applied(since, changes)).toEqual({ ...since, history: HISTORY });
  });

  it('do not fit if somebody else has changed the same', () => {
    const changes = differences(BELITSA, { ...BELITSA, history: HISTORY });
    expect(
      applied({ ...BELITSA, history: { ...HISTORY, text: 'Друго.' } }, changes),
    ).toBeUndefined();

    const moved = differences(BELITSA, { ...BELITSA, point: null });
    const elsewhere = { latitude: 42.8, longitude: 25.5 };
    expect(applied({ ...BELITSA, point: elsewhere }, moved)).toBeUndefined();

    const ohrid = { ...BELITSA, ours: 'Охрид' };
    const called = differences(ohrid, { ...ohrid, ours: 'Охри' });
    expect(applied({ ...ohrid, ours: 'Охрида' }, called)).toBeUndefined();

    const added = differences(BELITSA, { ...BELITSA, names: [FORMER, LOCAL] });
    expect(applied({ ...BELITSA, names: [LOCAL] }, added)).toBeUndefined();

    const taken = differences(BELITSA, { ...BELITSA, names: [] });
    expect(applied({ ...BELITSA, names: [] }, taken)).toBeUndefined();
    expect(applied({ ...BELITSA, names: [{ ...FORMER, until: 1935 }] }, taken)).toBeUndefined();
  });

  it('may also be none at all, but no change is about nothing', () => {
    expect(applied(BELITSA, {})).toEqual(BELITSA);
    expect(applied(BELITSA, { names: [{ before: null, after: null }] })).toBeUndefined();
  });
});

describe('the source of a name', () => {
  it('stays with a name that nobody has touched', () => {
    const said = ({ language, name, kind, since, until }: NameFact) => {
      return { language, name, kind, since, until };
    };
    const [former, local] = [said(FORMER), said(LOCAL)];
    expect(withSources([former, local], [FORMER])).toEqual([FORMER, LOCAL]);
    expect(withSources([{ ...former, since: null }], [FORMER])).toEqual([
      { ...FORMER, since: null, source: 'members' },
    ]);
  });
});

describe('what a machine can tell of a correction', () => {
  const VILLAGE: CorrectedPlace = { name: 'Белица', status: 'existing', isNamedByUs: false };
  const TOWN: CorrectedPlace = {
    name: 'Охрид',
    language: 'mk',
    status: 'existing',
    isNamedByUs: true,
  };
  const wrong = (changed: Partial<PlaceFacts>, place = VILLAGE) =>
    wrongParts({ ...BELITSA, ...(place === TOWN && { ours: 'Охрид' }), ...changed }, place, 2026);
  const named = (changed: Partial<NameFact>) => ({ names: [{ ...FORMER, ...changed }] });

  it('is nothing if everything can be so', () => {
    expect(wrong({ history: HISTORY })).toEqual([]);
    expect(wrong({}, TOWN)).toEqual([]);
    expect(
      wrong(named({ language: 'mk', name: 'Охрида', since: null, until: null }), TOWN),
    ).toEqual([]);
  });

  it('is that no place with an official name is called what we say', () => {
    expect(wrong({ ours: 'Белици' })).toEqual(['ours']);
    expect(wrong({ ours: 'Белици' }, { ...VILLAGE, isNamedByUs: true })).toEqual([]);
    expect(wrong({ ours: null }, { ...VILLAGE, isNamedByUs: true })).toEqual(['ours']);
    expect(wrong({ ours: null }, TOWN)).toEqual(['ours']);
    expect(wrong({ ours: 'Ohrid' }, TOWN)).toEqual(['ours']);
  });

  it('is that a place lies where Bulgarians have lived', () => {
    expect(wrong({ point: { latitude: 25.5, longitude: 42.9 } })).toEqual(['point']);
    expect(wrong({ point: null })).toEqual(['point']);
    expect(wrong({ point: null }, { ...VILLAGE, status: 'abandoned' })).toEqual([]);
  });

  it('is that its names can be names of it', () => {
    expect(wrong(named({ name: 'Trevnentsi' }))).toEqual(['names']);
    expect(wrong(named({ name: 'Белица' }))).toEqual(['names']);
    expect(wrong(named({ kind: 'foreign' }))).toEqual(['names']);
    expect(wrong({ names: [FORMER, { ...LOCAL, name: 'Belitsa' }] })).toEqual(['names']);
    expect(wrong(named({ until: 2027 }))).toEqual(['names']);
    expect(wrong(named({ since: 1877 }))).toEqual(['names']);
    expect(wrong(named({ since: 1940 }))).toEqual(['names']);
    expect(wrong({ names: [FORMER, { ...FORMER, kind: 'local' }] })).toEqual(['names']);
    // The new name for a place abroad is no longer one of the others.
    expect(wrong({ ours: 'Охри', ...named({ name: 'Охри' }) }, TOWN)).toEqual(['names']);
  });

  it('is how many names one place can have', () => {
    const many = (count: number) =>
      Array.from({ length: count }, (_, index) => {
        const letters = [Math.floor(index / 10), index % 10].map((digit) => 'абвгдежзик'[digit]);
        return { ...FORMER, name: `Село ${letters.join('')}` };
      });
    expect(wrong({ names: many(MOST_OTHER_NAMES) })).toEqual([]);
    expect(wrong({ names: many(MOST_OTHER_NAMES + 1) })).toEqual(['names']);
  });

  it('is how much there is to say, and that it says from where', () => {
    const long = (length: number) => ({ history: { ...HISTORY, text: 'а'.repeat(length) } });
    expect([19, 20, 3000, 3001].map((length) => wrong(long(length)).length)).toEqual([1, 0, 0, 1]);
    expect(wrong({ history: { ...HISTORY, source: 'Знам' } })).toEqual(['history']);
  });
});

describe('a name of a page', () => {
  it('goes to our lists without the years that nobody knows', () => {
    const written = { settlement: 12, language: 'bg', name: 'Белицата', kind: 'local' };
    expect(asPlaceName(12, LOCAL)).toStrictEqual({ ...written, source: 'members' });
    expect(asPlaceName(12, { ...LOCAL, since: 1900, until: 1950 })).toStrictEqual({
      ...written,
      ...{ since: 1900, until: 1950, source: 'members' },
    });
  });
});
