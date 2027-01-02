import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { missingCharacters, openFont, type FontRole } from './fonts.ts';

const OLD_LETTERS = 'ѢѣѪѫѬѭЪъЬьЙйЍѝЮюЯяЩщ';
const SAMPLE =
  'РоднаПаметъ пази разказите, снимките и имената на българските родове за идните поколения';

/** Width of the sample in Times New Roman, in units of its size. Measured once, in Liberation Serif,
 * which has the same widths. */
const TIMES_WIDTH = 40.2417;

const OUR_RULES = readFileSync(new URL('../styles/fonts.css', import.meta.url), 'utf8');

/** Greek, Vietnamese, and the signs of old church books: no text here needs them. */
const LEFT_OUT = /-(?:greek|greek-ext|vietnamese)-|^ponomar-extra-/u;

it('takes each letter from a file that has it', () => {
  const { resolve } = createRequire(import.meta.url);
  const theirs = [
    '@fontsource-variable/alegreya/wght.css',
    '@fontsource-variable/alegreya/wght-italic.css',
    '@fontsource/ponomar/400.css',
  ].flatMap((file) => lettersOfFiles(readFileSync(resolve(file), 'utf8')));
  const taken = theirs.filter(([file]) => !LEFT_OUT.test(file));
  const vietnamese = theirs.find(([file]) => file.includes('-vietnamese-'))?.[1];
  const ours = lettersOfFiles(
    OUR_RULES.replace(/@font-face \{\s*font-family: 'Borrowed.*?\}/su, ''),
  );
  expect(new Set(ours.map(([file]) => file))).toEqual(new Set(taken.map(([file]) => file)));

  const mistakes = taken.flatMap(([file, letters]) =>
    [...letters].flatMap((letter) => {
      const isOfThisFont = ([other]: [file: string, letters: Set<number>]) =>
        fontOf(other) === fontOf(file);
      // Where two rules name a letter, browsers go by the later one.
      const used = ours.filter(isOfThisFont).findLast(([, named]) => named.has(letter))?.[0];
      const isRight = taken.some(([other, has]) => other === used && has.has(letter));
      // Texts hold a letter and its accent as one sign, so a lone accent can do without our font.
      const isLoneAccent = used === undefined && /\p{M}/u.test(String.fromCodePoint(letter));
      const isNotNeeded = isLoneAccent || vietnamese?.has(letter) === true;
      return isRight || isNotNeeded ? [] : [`U+${letter.toString(16)} of ${file} from ${used}`];
    }),
  );
  expect(mistakes).toEqual([]);
});

/** "alegreya-latin-ext-wght-italic.woff2" belongs to "alegreya italic". */
function fontOf(file: string): string {
  return `${file.split('-', 1)[0]} ${file.includes('italic') ? 'italic' : 'normal'}`;
}

/** The font files that some rules name, each with the letters that it is used for. */
function lettersOfFiles(css: string): [file: string, letters: Set<number>][] {
  const rules = css.matchAll(/([\w-]+\.woff2)[^;]*;\s*unicode-range:([^;]+);/gu);
  return [...rules].map(([, file = '', ranges = '']) => [
    file,
    new Set(ranges.split(',').flatMap((range) => lettersOf(range))),
  ]);
}

/** "U+2018-201A" are three letters. */
function lettersOf(range: string): number[] {
  const [first = 0, last = first] = range
    .trim()
    .slice(2)
    .split('-')
    .map((point) => Number.parseInt(point, 16));
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

it('borrows from the heading font only what the text font does not have', () => {
  const has = (role: FontRole) => openFont(role).some((font) => font.hasGlyphForCodePoint(0x46d));
  expect([has('text'), has('heading')]).toEqual([false, true]);
});

describe.each(['text', 'heading'] satisfies FontRole[])('the %s font', (role) => {
  it('has the letters that left Bulgarian spelling in 1945', () => {
    expect(missingCharacters(role, OLD_LETTERS)).toEqual([]);
  });

  it('has everything a Bulgarian or English text needs', () => {
    const letters = 'абвгдежзийклмнопрстуфхцчшщъьюя';
    const text = `${letters}${letters.toUpperCase()}abcxyzABCXYZ0123456789.,;:!?()'-–„“”’«»€ ©`;
    expect(missingCharacters(role, text)).toEqual([]);
  });

  it('reports what it can not draw, once', () => {
    expect(missingCharacters(role, 'а漢 漢\n')).toEqual(['漢']);
  });

  it('is replaced by letters of the same size until it arrives', () => {
    const fonts = openFont(role);
    const [main] = fonts;
    const width = [...SAMPLE].reduce((sum, character) => {
      const point = character.codePointAt(0) ?? 0;
      const font = fonts.find((one) => one.hasGlyphForCodePoint(point));
      return sum + (font?.glyphForCodePoint(point).advanceWidth ?? 0) / (font?.unitsPerEm ?? 1);
    }, 0);
    const stretch = width / TIMES_WIDTH;
    const share = (height = 0) => (Math.abs(height) / (main?.unitsPerEm ?? 1) / stretch) * 100;

    const family = { text: 'Alegreya', heading: 'Ponomar' }[role];
    const face = fallbackFace(family);
    expect(face['size-adjust']).toBeCloseTo(stretch * 100, 1);
    expect(face['ascent-override']).toBeCloseTo(share(main?.ascent), 1);
    expect(face['descent-override']).toBeCloseTo(share(main?.descent), 1);
    expect(face['line-gap-override']).toBeCloseTo(share(main?.lineGap), 1);
  });
});

function fallbackFace(family: string): Record<string, number> {
  const [, rules = ''] = OUR_RULES.split(`font-family: '${family} Fallback';`);
  const matches = rules.slice(0, rules.indexOf('}')).matchAll(/([\w-]+): ([\d.]+)%;/gu);
  return Object.fromEntries([...matches].map(([, name = '', value]) => [name, Number(value)]));
}
