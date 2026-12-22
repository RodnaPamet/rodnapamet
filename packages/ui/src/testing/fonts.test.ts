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

it('uses the fonts for the same letters as the packages say, and leaves out only two scripts', () => {
  const { resolve } = createRequire(import.meta.url);
  const theirs = [
    '@fontsource-variable/alegreya/wght.css',
    '@fontsource-variable/alegreya/wght-italic.css',
    '@fontsource/ponomar/400.css',
  ].flatMap((file) => lettersOfFiles(readFileSync(resolve(file), 'utf8')));
  const wanted = theirs.filter(([file]) => !/-(?:greek|greek-ext|vietnamese)-/u.test(file));
  expect(wanted.length).toBeGreaterThan(10);
  expect(
    lettersOfFiles(OUR_RULES.replace(/@font-face \{\s*font-family: 'Borrowed.*?\}/su, '')),
  ).toEqual(wanted);
});

/** The font files that some rules name, each with the letters that it is used for. */
function lettersOfFiles(css: string): [file: string, letters: string][] {
  const rules = css.matchAll(/([\w-]+\.woff2)[^;]*;\s*unicode-range:([^;]+);/gu);
  return [...rules].map(([, file = '', letters = '']) => [file, letters.replaceAll(/\s/gu, '')]);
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
