import { describe, expect, it } from 'vitest';

import type { Mention } from './mention.ts';
import { checksFor, isCorrectedFreely, isExplained, reviewReasons, type Sent } from './review.ts';

const TODAY = '2026-12-25';

/** An old photograph from somebody whose work we know. */
const PHOTO: Sent = {
  kind: 'photo',
  when: { earliest: '1935-01-01', latest: '1935-12-31' },
  rights: 'expired',
  showsLiving: false,
  mentions: [],
  isWatched: false,
  isDouble: false,
  holdsNumber: false,
  isTrusted: true,
};

const GANA: Mention = {
  id: 'one',
  role: 'shown',
  name: 'баба Гана',
  declared: 'deceased',
  declaredBy: 'ana',
  confirmedBy: null,
  bornIn: null,
  diedIn: null,
  position: null,
};

const reasons = (sent: Partial<Sent>) => reviewReasons({ ...PHOTO, ...sent }, TODAY);
const withSomebody = (facts: Partial<Mention>, sent: Partial<Sent> = {}) =>
  reasons({ ...sent, mentions: [{ ...GANA, ...facts }] });

describe('one of us looks at an item first', () => {
  it('not if a trusted member sends an old photograph of the dead', () => {
    expect(reasons({})).toEqual([]);
    expect(withSomebody({})).toEqual([]);
  });

  it('if we do not know the contributor, or have sent the item back before', () => {
    expect(reasons({ isTrusted: false })).toEqual(['new_contributor']);
    expect(reasons({ isWatched: true })).toEqual(['watched']);
  });

  it('if everybody can already see the same file elsewhere', () => {
    expect(reasons({ isDouble: true })).toEqual(['double']);
  });

  it('if somebody who lives can be recognised, or nobody has said that nobody can', () => {
    expect(reasons({ showsLiving: true })).toEqual(['living']);
    expect(reasons({ showsLiving: null })).toEqual(['living']);
  });

  it('if somebody is mentioned who may live, whatever else the contributor has said', () => {
    expect(withSomebody({ declared: 'living' })).toEqual(['living']);
    expect(withSomebody({ declared: 'unknown' })).toEqual(['living']);
    expect(withSomebody({ declared: 'unknown', bornIn: 1890 })).toEqual([]);
    expect(withSomebody({ declared: 'unknown' }, { when: { latest: '1910-12-31' } })).toEqual([]);
  });

  it('if somebody was a child then, also if they have died since', () => {
    expect(withSomebody({ bornIn: 1917 })).toEqual(['child']);
    expect(withSomebody({ bornIn: 1935 })).toEqual(['child']);
    expect(withSomebody({ bornIn: 1916 })).toEqual([]);
    expect(withSomebody({ bornIn: 1925, role: 'made' })).toEqual([]);
    expect(withSomebody({ bornIn: 1925, role: 'named' })).toEqual(['child']);
    expect(withSomebody({ bornIn: 1925 }, { when: {} })).toEqual([]);
  });

  it('not if the child would be older than anybody today', () => {
    const when = { earliest: '1914-01-01', latest: '1914-12-31' };
    expect(withSomebody({ bornIn: 1910 }, { when })).toEqual([]);
  });

  it('if it is a recording', () => {
    expect(reasons({ kind: 'audio' })).toEqual(['recording']);
  });

  it.each(['document', 'book'] as const)('if it is a %s from after 1950', (kind) => {
    const until = (latest: string) => reasons({ kind, when: { earliest: '1935-01-01', latest } });
    expect(until('1950-12-31')).toEqual([]);
    expect(until('1951-01-01')).toEqual(['recent_document']);
    expect(reasons({ kind, when: {} })).toEqual(['recent_document']);
  });

  it.each(['photo', 'album', 'map'] as const)('not because a %s is from after 1950', (kind) => {
    expect(reasons({ kind, when: { latest: '1990-12-31' } })).toEqual([]);
  });

  it('if a program has read a personal number, whenever it was written', () => {
    const when = { latest: '1920-12-31' };
    expect(reasons({ kind: 'document', when, holdsNumber: true })).toEqual(['personal_number']);
  });

  it('if somebody has to read why we may show it', () => {
    expect(reasons({ rights: 'own_work' })).toEqual([]);
    expect(reasons({ rights: 'permission' })).toEqual(['rights']);
    expect(reasons({ rights: 'author_unknown' })).toEqual(['rights']);
    expect(reasons({ rights: null })).toEqual(['rights']);
  });

  it('for all of the reasons at once', () => {
    const sent = {
      kind: 'audio',
      rights: null,
      showsLiving: true,
      isTrusted: false,
      isWatched: true,
      isDouble: true,
      holdsNumber: true,
    } as const;
    expect(withSomebody({ bornIn: 1930 }, sent)).toEqual([
      'new_contributor',
      'watched',
      'living',
      'child',
      'recording',
      'personal_number',
      'rights',
      'double',
    ]);
  });
});

describe('a correction by somebody whom we trust', () => {
  const isFree = (sent: Partial<Sent>) => isCorrectedFreely({ ...PHOTO, ...sent }, TODAY);

  it('takes effect at once on what they could publish without us', () => {
    expect(isFree({})).toBe(true);
    // By which right we show it, one of us has read already.
    expect(isFree({ rights: 'permission' })).toBe(true);
  });

  it('waits where one of us always looks first', () => {
    expect(isFree({ showsLiving: true })).toBe(false);
    expect(isFree({ isWatched: true })).toBe(false);
    expect(isFree({ holdsNumber: true })).toBe(false);
    expect(isFree({ kind: 'document', when: {} })).toBe(false);
  });
});

describe('what one of us does before everybody sees an item', () => {
  it('is to read all of it and to look at each picture', () => {
    expect(checksFor('photo', [])).toEqual(['words', 'pictures']);
    expect(checksFor('book', ['recent_document', 'watched', 'new_contributor'])).toEqual([
      'words',
      'pictures',
    ]);
  });

  it('is to listen to a recording, and to how everybody in it agrees', () => {
    const heard = ['words', 'sound', 'consent'];
    expect(checksFor('audio', ['recording'])).toEqual(heard);
    // Whoever speaks has agreed to it. Nobody's face is in it.
    expect(checksFor('audio', ['recording', 'living', 'child'])).toEqual(heard);
  });

  it('is more if living people, rights or a second copy are the reason', () => {
    expect(checksFor('photo', ['living'])).toEqual(['words', 'pictures', 'living']);
    expect(checksFor('photo', ['child'])).toEqual(['words', 'pictures', 'living']);
    expect(checksFor('map', ['rights', 'double'])).toEqual([
      'words',
      'pictures',
      'rights',
      'double',
    ]);
    expect(checksFor('audio', ['rights', 'double'])).toEqual([
      'words',
      'sound',
      'consent',
      'rights',
      'double',
    ]);
  });
});

describe('the reasons for sending an item back', () => {
  it('tell the contributor what to do, or words do', () => {
    expect(isExplained(['living_person'], null)).toBe(true);
    expect(isExplained(['living_person', 'other'], null)).toBe(false);
    expect(isExplained(['other'], 'На снимката няма нищо.')).toBe(true);
  });
});
