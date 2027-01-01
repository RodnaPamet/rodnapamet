import type { NameFact } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { changesInWords, linesInWords } from '../../src/accounts/changes.ts';

const FORMER: NameFact = {
  ...{ language: 'bg', name: 'Башкьой', kind: 'former', since: null, until: 1878 },
  source: 'wikidata',
};
const LOCAL: NameFact = {
  ...FORMER,
  name: 'Главан',
  kind: 'local',
  since: 1700,
  source: 'members',
};

describe('what somebody suggested for a page, in words', () => {
  const inBulgarian = (changes: Parameters<typeof changesInWords>[0]) =>
    changesInWords(changes, bg.copy.changes, 'bg');

  it('says what was there and what comes instead', () => {
    expect(
      inBulgarian({
        ours: { before: 'Охрид', after: 'Лихнида' },
        point: { before: null, after: { latitude: 42.5, longitude: 27.6 } },
      }),
    ).toBe('Име: Лихнида вместо Охрид; На картата: 42.5, 27.6 вместо никъде');
    expect(
      changesInWords(
        { point: { before: { latitude: 42.5, longitude: 27.6 }, after: null } },
        en.copy.changes,
        'en',
      ),
    ).toBe('On the map: nowhere instead of 42.5, 27.6');
  });

  it('tells names with their language, kind and years', () => {
    expect(
      inBulgarian({
        names: [
          { before: null, after: LOCAL },
          { before: FORMER, after: null },
          { before: FORMER, after: { ...FORMER, until: null } },
          { before: null, after: null },
        ],
      }),
    ).toBe(
      [
        'Ново име: Главан (български, местно, от 1700, до 1878)',
        'Без името Башкьой (български, старо, до 1878)',
        'Име: Башкьой (български, старо) вместо Башкьой (български, старо, до 1878)',
      ].join('; '),
    );
  });

  it('gives the history with its source', () => {
    const history = { text: 'Тук е имало {мелници}.', source: 'Летописна книга' };
    expect(inBulgarian({ history: { before: null, after: history } })).toBe(
      'История: Тук е имало {мелници}. (източник: Летописна книга)',
    );
    expect(inBulgarian({ history: { before: history, after: null } })).toBe('Без историята');
  });
});

describe('what somebody has put right in a text, in words', () => {
  it('names the lines', () => {
    const changes = [
      { at: 0, before: ['Протоколь'], after: ['Протоколъ {отъ}'] },
      { at: 3, before: [], after: ['събранието', 'на селото'] },
      { at: 5, before: ['~'], after: [] },
    ];
    expect(linesInWords(changes, bg.copy.lines)).toBe(
      '„Протоколъ {отъ}“ вместо „Протоколь“; Ново: „събранието / на селото“; Без „~“',
    );
    expect(linesInWords(changes.slice(2), en.copy.lines)).toBe('Without “~”');
  });

  it('says so if the text was right', () => {
    expect(linesInWords([], bg.copy.lines)).toBe('Нищо, само потвърждение, че текстът е верен');
  });
});
