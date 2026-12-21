import { describe, expect, it } from 'vitest';
import { excerpts, findings, repositoryOf } from '../../tests/memory.ts';
import { translations } from './translations.ts';

const BG = 'apps/web/messages/bg.json';
const EN = 'apps/web/messages/en.json';
const files = (bg: unknown, en: unknown) => ({
  [BG]: JSON.stringify(bg),
  [EN]: JSON.stringify(en),
});
const check = (bg: unknown, en: unknown) => excerpts(translations, files(bg, en));

describe('R7 translations', () => {
  it('accepts languages that match, whatever the order', () => {
    const bg = {
      home: { title: 'Родъ', count: '{n, plural, one {# село} other {# села}} въ {area}' },
      note: 'Виж <link>тук</link>',
    };
    const en = {
      note: 'See <link>here</link>',
      home: { count: '{n, plural, one {# village} other {# villages}} in {area}', title: 'Kin' },
    };
    expect(translations.measure(repositoryOf(files(bg, en)))).toEqual({
      inspected: 3,
      findings: [],
    });
  });

  it.each([
    ['a missing text', { a: { b: 'х' } }, { a: {} }, ['a.b: missing']],
    ['an empty text', { a: 'х' }, { a: ' ' }, ['a: empty']],
    ['a leftover text', {}, { old: 'x' }, [`old: not in ${BG}`]],
    ['a renamed placeholder', { a: '{name}' }, { a: '{nom}' }, ['a: has {nom}, expected {name}']],
    ['a lost tag', { a: '<b>х</b>' }, { a: 'x' }, ['a: has {}, expected {<b>}']],
    [
      'a placeholder lost inside a choice',
      { a: '{sex, select, f {родена {year}} other {роден {year}}}' },
      { a: '{sex, select, f {born} other {born}}' },
      ['a: has {sex}, expected {sex, year}'],
    ],
    ['a broken text', { a: '{x}' }, { a: '{x' }, ['a: cannot be parsed']],
    ['a broken original', { a: '{x' }, { a: '{x}' }, ['a: cannot be parsed']],
  ])('finds %s', (_name, bg, en, expected) => {
    expect(check(bg, en)).toEqual(expected);
  });

  it('finds a missing language', () => {
    expect(findings(translations, { 'messages/bg.json': '{"a":"х"}' })).toEqual([
      { file: 'messages/en.json', line: 1, excerpt: 'file is missing' },
      { file: 'messages/en.json', line: 1, excerpt: 'a: missing' },
    ]);
  });
});
