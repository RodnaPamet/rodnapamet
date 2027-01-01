import { describe, expect, it } from 'vitest';

import { CONSENT_WAYS, type ConsentGiven } from '../consent/purposes.ts';
import { VISITOR } from '../privacy/viewer.ts';
import { redactSpeakers, type Speaker } from '../visibility/redact.ts';
import {
  canAgree,
  heardFrom,
  initialsOf,
  isSpokenFor,
  missingOfInterview,
  purposeFor,
  wrongOfInterview,
  type Chapter,
  type Interview,
  type SpeakerConsent,
  type ToldSpeaker,
} from './interview.ts';

const TODAY = '2027-01-01';
const FILES = new Map([
  ['long', 600],
  ['new', null],
]);

const DONKA: ToldSpeaker = {
  id: 'donka',
  name: 'Донка Иванова',
  declared: 'living',
  bornIn: null,
  diedIn: null,
  age: 78,
  relation: 'grandparent',
  shownAs: 'initials',
};
const STORY: Interview = { form: 'story', story: 'legend', chapters: [], speakers: [DONKA] };

const chapter = (about: Partial<Chapter>): Chapter => ({
  ...{ file: 'long', second: 0, question: null, title: 'За чешмата' },
  ...about,
});

describe('an interview', () => {
  const wrongOf = (about: Partial<Interview>) =>
    wrongOfInterview({ ...STORY, ...about }, FILES, TODAY);

  it('is right as it is usually told', () => {
    expect(wrongOf({})).toEqual([]);
    expect(wrongOf({ form: null, story: null, speakers: [] })).toEqual([]);
  });

  it('has a kind of story only if it is a story', () => {
    expect(wrongOf({ form: 'talk' })).toEqual(['story']);
    expect(wrongOf({ form: null })).toEqual(['story']);
    expect(wrongOf({ form: 'talk', story: null })).toEqual([]);
  });

  it('has chapters within its own files, and one at a time', () => {
    const chapters = [
      chapter({}),
      chapter({ second: 599 }),
      chapter({ second: 600 }),
      chapter({ second: 599 }),
      chapter({ file: 'new', second: 599 }),
      chapter({ file: 'of somebody else' }),
    ];
    expect(wrongOf({ chapters })).toEqual([
      'chapters.2.second',
      'chapters.3.second',
      'chapters.5.file',
    ]);
  });

  it('has the thirteen questions only among the values, and a title everywhere else', () => {
    const chapters = [
      chapter({ question: 1, title: null }),
      chapter({ second: 9, question: null, title: null }),
      chapter({ second: 10, question: 2 }),
    ];
    const values = { form: 'values', story: null, chapters } as const;
    expect(wrongOf(values)).toEqual(['chapters.1.title']);
    expect(wrongOf({ ...values, form: 'talk' })).toEqual([
      'chapters.0.question',
      'chapters.1.title',
      'chapters.2.question',
    ]);
  });
});

describe('a speaker', () => {
  const wrongOf = (...speakers: Partial<ToldSpeaker>[]) =>
    wrongOfInterview(
      { ...STORY, speakers: speakers.map((about, n) => ({ ...DONKA, id: String(n), ...about })) },
      FILES,
      TODAY,
    );

  it('is told of once, and only one of them is the contributor', () => {
    expect(wrongOf({ id: 'same' }, { id: 'same' })).toEqual(['speakers.1.id']);
    expect(wrongOf({ relation: 'self' }, {}, { relation: 'self' })).toEqual([
      'speakers.2.relation',
    ]);
    expect(wrongOf({}, { relation: 'self' })).toEqual([]);
    expect(wrongOf({ relation: 'self', declared: 'unknown' })).toEqual(['speakers.0.declared']);
    expect(wrongOf({ relation: 'kin', declared: 'unknown' })).toEqual([]);
  });

  it('has a name with letters', () => {
    expect(wrongOf({ name: '(?)' })).toEqual(['speakers.0.name']);
  });

  it('has years that can be right', () => {
    expect(wrongOf({}, { declared: 'deceased', bornIn: 1900, diedIn: 1890 })).toEqual([
      'speakers.1.diedIn',
    ]);
  });

  it('who may be alive is grown up', () => {
    expect(wrongOf({ age: 18 })).toEqual([]);
    expect(wrongOf({ age: 17 })).toEqual(['speakers.0.age']);
    expect(wrongOf({ age: 17, declared: 'unknown' })).toEqual(['speakers.0.age']);
    expect(wrongOf({ age: null })).toEqual([]);
    expect(wrongOf({ age: null, bornIn: 2009 })).toEqual(['speakers.0.age']);
    expect(wrongOf({ age: 18, bornIn: 2009 })).toEqual([]);
    expect(wrongOf({ age: null, bornIn: 2008 })).toEqual([]);
  });

  it('who was a child in an old recording has grown up, or has died', () => {
    expect(wrongOf({ age: 9, bornIn: 1970 })).toEqual([]);
    expect(wrongOf({ age: 9, declared: 'deceased' })).toEqual([]);
  });
});

describe('before others may look at an interview', () => {
  it('says what is missing', () => {
    expect(missingOfInterview(STORY)).toEqual([]);
    expect(missingOfInterview({ form: null, story: null, chapters: [], speakers: [] })).toEqual([
      'form',
      'speakers',
    ]);
    expect(missingOfInterview({ ...STORY, story: null })).toEqual(['story']);
    expect(missingOfInterview({ ...STORY, form: 'values', story: null })).toEqual([]);
  });

  it('needs the age of everybody who may be alive', () => {
    const gone = { ...DONKA, age: null, declared: 'deceased' } as const;
    const unknown = { ...DONKA, age: null, declared: 'unknown' } as const;
    expect(missingOfInterview({ ...STORY, speakers: [gone, unknown, DONKA] })).toEqual([
      'speakers.1.age',
    ]);
  });
});

describe('the consent of a speaker', () => {
  const GIVEN = new Date('2027-01-01T10:00:00Z');
  const spoken: SpeakerConsent = {
    ...{ purpose: 'recording', way: 'spoken' },
    ...{ givenAt: GIVEN, endedAt: null },
  };
  const living = { declared: 'living', relation: 'kin' } as const;
  const gone = { declared: 'deceased', relation: 'parent' } as const;
  const heard = { isHeard: true, lastFile: null };

  it('is asked of somebody else once they have died', () => {
    expect(purposeFor(gone)).toBe('remembered');
    expect(purposeFor(living)).toBe('recording');
    expect(purposeFor({ declared: 'unknown' })).toBe('recording');
  });

  it('is more than the word of the contributor, unless it is about themselves or their dead', () => {
    const waysOf = (who: Parameters<typeof canAgree>[0], isHeard: boolean): ConsentGiven[] =>
      CONSENT_WAYS.filter((way) => canAgree(who, way, isHeard));
    const you = { ...living, relation: 'self' } as const;
    expect([waysOf(you, false), waysOf(you, true)]).toEqual([['tap'], []]);
    expect([waysOf(living, false), waysOf(living, true)]).toEqual([['signed'], ['spoken']]);
    expect([waysOf(gone, false), waysOf(gone, true)]).toEqual([['tap', 'spoken', 'signed'], []]);
    for (const relation of ['neighbour', 'friend', 'other'] as const)
      expect(waysOf({ ...gone, relation }, false)).toEqual(['spoken', 'signed']);
  });

  it('stands until it is taken back', () => {
    expect(isSpokenFor(living, spoken, heard)).toBe(true);
    expect(isSpokenFor(living, { ...spoken, endedAt: GIVEN }, heard)).toBe(false);
    expect(isSpokenFor(living, undefined, heard)).toBe(false);
  });

  it('needs the place where it is heard', () => {
    const silent = { isHeard: false, lastFile: null };
    expect(isSpokenFor(living, spoken, silent)).toBe(false);
    expect(isSpokenFor(living, { ...spoken, way: 'signed' }, silent)).toBe(true);
    expect(isSpokenFor(gone, { ...spoken, purpose: 'remembered' }, silent)).toBe(true);
  });

  it('outlives the speaker, but nobody agrees for the living', () => {
    expect(isSpokenFor(gone, spoken, heard)).toBe(true);
    const remembered = { ...spoken, purpose: 'remembered', way: 'tap' } as const;
    expect(isSpokenFor(gone, remembered, heard)).toBe(true);
    expect(isSpokenFor(living, remembered, heard)).toBe(false);
    expect(isSpokenFor({ ...living, declared: 'unknown' }, remembered, heard)).toBe(false);
  });

  it('counts for nothing once somebody else turns out to be speaking', () => {
    const own = { ...spoken, way: 'tap' } as const;
    const silent = { isHeard: false, lastFile: null };
    expect(isSpokenFor({ ...living, relation: 'self' }, own, silent)).toBe(true);
    expect(isSpokenFor(living, own, silent)).toBe(false);
    expect(isSpokenFor({ ...living, relation: 'self' }, spoken, heard)).toBe(false);
    const byFamily = { ...own, purpose: 'remembered' } as const;
    expect(isSpokenFor(gone, byFamily, silent)).toBe(true);
    expect(isSpokenFor({ ...gone, relation: 'friend' }, byFamily, silent)).toBe(false);
  });

  it('is about the files that were there', () => {
    const since = (lastFile: Date) => isSpokenFor(living, spoken, { isHeard: true, lastFile });
    expect(since(GIVEN)).toBe(true);
    expect(since(new Date(GIVEN.getTime() + 1))).toBe(false);
  });

  it('leaves fourteen days to think it over, counted from the last of them', () => {
    const later = new Date('2027-01-05T09:30:00Z');
    expect(heardFrom([GIVEN])).toEqual(new Date('2027-01-15T10:00:00Z'));
    expect(heardFrom([later, GIVEN])).toEqual(new Date('2027-01-19T09:30:00Z'));
  });
});

describe('initials', () => {
  it('are of the names and not of the words around them', () => {
    expect(initialsOf('Донка Иванова Петрова')).toBe('Д. И. П.');
    expect(initialsOf('баба Гана')).toBe('Г.');
    expect(initialsOf('  д-р  Иван  П. ')).toBe('И. П.');
    expect(initialsOf('„Чичо“ Стоян')).toBe('Ч. С.');
  });

  it('are there also without a capital letter', () => {
    expect(initialsOf('донка иванова')).toBe('Д.');
    expect(initialsOf('78')).toBe('');
  });
});

describe('the speakers of a published recording', () => {
  const item = { contributor: 'ana', when: { earliest: '2026-05-01', latest: '2026-05-31' } };
  const speaker: Speaker = {
    ...DONKA,
    ...{ role: 'speaks', declaredBy: 'ana', confirmedBy: null, position: null },
    ...{ bornIn: 1948, age: 78, isNamed: false },
    home: { settlement: '12', region: 'SML' },
  };
  const see = (about: Partial<Speaker>, viewer: Parameters<typeof redactSpeakers>[0] = VISITOR) =>
    redactSpeakers(viewer, item, [{ ...speaker, ...about }], TODAY)[0];
  const ALL = {
    ...{ id: 'donka', name: 'Донка Иванова', bornIn: 1948, age: 78, settlement: '12' },
  };

  it('have initials, or an age and a region', () => {
    expect(see({})).toEqual({ id: 'donka', initials: 'Д. И.' });
    expect(see({ shownAs: 'age' })).toEqual({ id: 'donka', age: 78, region: 'SML' });
    expect(see({ shownAs: 'age', home: null, age: null })).toEqual({ id: 'donka' });
    const abroad = { settlement: '12', region: null };
    expect(see({ shownAs: 'age', home: abroad })).toEqual({ id: 'donka', age: 78 });
    expect(see({}, { kind: 'member', id: 'boyan' })).toEqual({ id: 'donka', initials: 'Д. И.' });
  });

  it('have a name only if they want it, and never a year of birth', () => {
    const named = { id: 'donka', name: 'Донка Иванова', age: 78, settlement: '12' };
    expect(see({ isNamed: true })).toEqual(named);
    expect(see({ isNamed: true, home: null, age: null })).toEqual({
      ...{ id: 'donka', name: 'Донка Иванова' },
    });
  });

  it('are named once they have died and somebody else says so', () => {
    const died = { declared: 'deceased', diedIn: 2026 } as const;
    expect(see(died)).toEqual({ id: 'donka', initials: 'Д. И.' });
    expect(see({ ...died, confirmedBy: 'boyan' })).toEqual({ ...ALL, diedIn: 2026 });
    expect(see({ ...died, confirmedBy: 'boyan', isNamed: true })).toEqual({ ...ALL, diedIn: 2026 });
  });

  it('are all there for the contributor, and for the one of us who looks at the recording', () => {
    expect(see({}, { kind: 'member', id: 'ana' })).toEqual({
      ...ALL,
      ...{ declared: 'living', relation: 'grandparent', shownAs: 'initials' },
    });
    const looked = { ...item, reviewer: 'vera' };
    const names = (id: string) =>
      redactSpeakers({ kind: 'member', id }, looked, [speaker], TODAY).map(({ name }) => name);
    expect([names('vera'), names('boyan')]).toEqual([['Донка Иванова'], [undefined]]);
    const forAll = { ...item, contributor: null };
    expect(redactSpeakers({ kind: 'member', id: 'ana' }, forAll, [speaker], TODAY)).toEqual([
      { id: 'donka', initials: 'Д. И.' },
    ]);
  });
});
