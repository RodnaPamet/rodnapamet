import { describe, expect, it } from 'vitest';

import { MOST_SETTLEMENTS, wrongOfItem, type ItemFacts } from './item.ts';

const TODAY = '2026-12-25';

/** A photograph of which everything is told. */
const PHOTO: ItemFacts = {
  kind: 'photo',
  title: 'Сватба край чешмата',
  description: null,
  dated: 'около 1935 година',
  date: { edtf: '1935~', calendar: null },
  settlements: ['1847'],
  holder: 'contributor',
  institution: null,
  source: null,
  rights: 'author_unknown',
  rightsNote: null,
  language: null,
  showsLiving: false,
};

const wrongOf = (facts: Partial<ItemFacts>) => wrongOfItem({ ...PHOTO, ...facts }, TODAY);

describe('before an item is sent', () => {
  it('a photograph of which everything is told is ready', () => {
    expect(wrongOf({})).toEqual([]);
  });

  it('nobody has to know when and where it was', () => {
    const facts = { dated: null, date: null, settlements: [], rights: 'own_work' } as const;
    expect(wrongOf(facts)).toEqual([]);
    expect(wrongOf({ date: null, rights: 'own_work' })).toEqual([]);
  });

  it('an empty draft lacks what everybody can tell', () => {
    const nothing = {
      title: null,
      dated: null,
      date: null,
      settlements: [],
      holder: null,
      rights: null,
      showsLiving: null,
    };
    expect(wrongOf(nothing)).toEqual(['title', 'holder', 'rights', 'showsLiving']);
  });

  it('a date for computers stands beside the one in words', () => {
    expect(wrongOf({ dated: null })).toEqual(['dated']);
  });

  it('its date has to be one', () => {
    expect(wrongOf({ date: { edtf: '1935-06', calendar: null }, rights: 'own_work' })).toEqual([
      'date',
    ]);
  });

  it('no place stands there twice, and not more of them than there can be', () => {
    const places = (count: number) =>
      Array.from({ length: count }, (_, index) => String(index + 1));
    expect(wrongOf({ settlements: ['1847', '1847'] })).toEqual(['settlements']);
    expect(wrongOf({ settlements: places(MOST_SETTLEMENTS) })).toEqual([]);
    expect(wrongOf({ settlements: places(MOST_SETTLEMENTS + 1) })).toEqual(['settlements']);
  });

  it('only an institution that has the original is named', () => {
    expect(wrongOf({ holder: 'institution' })).toEqual(['institution']);
    expect(wrongOf({ institution: 'Музей' })).toEqual(['institution']);
    expect(wrongOf({ holder: 'institution', institution: 'Музей' })).toEqual([]);
  });

  it('somebody says what language is spoken in a recording', () => {
    expect(wrongOf({ kind: 'audio' })).toEqual(['language']);
    expect(wrongOf({ kind: 'audio', language: 'bg' })).toEqual([]);
  });
});

describe('why we may show it', () => {
  it('needs a few words where one of us has to check it', () => {
    expect(wrongOf({ rights: 'expired' })).toEqual(['rightsNote']);
    expect(wrongOf({ rights: 'permission' })).toEqual(['rightsNote']);
    expect(wrongOf({ rights: 'permission', rightsNote: 'Писмо от внучката' })).toEqual([]);
    expect(wrongOf({ rights: 'own_work' })).toEqual([]);
  });

  it.each([
    ['1955', null, []],
    ['1956-12-24', 'gregorian', []],
    ['1956-12-25', 'gregorian', ['rights']],
    ['1952~', null, ['rights']],
    ['../1912', null, []],
    ['1944/..', null, ['rights']],
  ] as const)('nobody knows who made it, and it is from %s', (edtf, calendar, wrong) => {
    expect(wrongOf({ date: { edtf, calendar } })).toEqual(wrong);
  });

  it('nobody knows who made it nor when', () => {
    expect(wrongOf({ date: null })).toEqual(['rights']);
  });

  it.each([
    ['1956', null, []],
    ['1957', null, ['rights']],
    ['1956-12-24', 'gregorian', []],
    ['1956-12-25', 'gregorian', ['rights']],
    ['../1960', null, []],
    ['1950/1970', null, []],
  ] as const)('who made it is dead for 70 years, and it is from %s', (edtf, calendar, wrong) => {
    const facts = { rights: 'expired', rightsNote: 'Починал през 1950 г.' } as const;
    expect(wrongOf({ ...facts, date: { edtf, calendar } })).toEqual(wrong);
  });

  it('is not judged by a date that is wrong itself', () => {
    const facts = { rights: 'expired', rightsNote: 'Починал през 1950 г.' } as const;
    expect(wrongOf({ ...facts, date: { edtf: '1970-13', calendar: null } })).toEqual(['date']);
  });
});
