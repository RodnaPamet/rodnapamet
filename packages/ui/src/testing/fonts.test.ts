import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { missingCharacters, openFont, type FontRole } from './fonts.ts';

const OLD_LETTERS = 'ѢѣѪѫѬѭЪъЬьЙйЍѝЮюЯяЩщ';
const SAMPLE =
  'РоднаПаметъ пази разказите, снимките и имената на българските родове за идните поколения';

/** Width of the sample in Times New Roman, in units of its size. Measured once, in Liberation Serif,
 * which has the same widths. */
const TIMES_WIDTH = 40.2417;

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
  const css = readFileSync(new URL('../styles/fonts.css', import.meta.url), 'utf8');
  const [, rules = ''] = css.split(`font-family: '${family} Fallback';`);
  const matches = rules.slice(0, rules.indexOf('}')).matchAll(/([\w-]+): ([\d.]+)%;/gu);
  return Object.fromEntries([...matches].map(([, name = '', value]) => [name, Number(value)]));
}
