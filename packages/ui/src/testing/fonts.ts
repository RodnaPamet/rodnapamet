import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { create, type Font } from 'fontkit';

const FILES = {
  text: ['cyrillic', 'cyrillic-ext', 'latin', 'latin-ext'].map(
    (part) => `@fontsource-variable/alegreya/files/alegreya-${part}-wght-normal.woff2`,
  ),
  heading: ['cyrillic', 'cyrillic-ext', 'latin'].map(
    (part) => `@fontsource/ponomar/files/ponomar-${part}-400-normal.woff2`,
  ),
};

export type FontRole = keyof typeof FILES;

const { resolve } = createRequire(import.meta.url);

/** The files that together make one font. Browsers fetch only the ones that a page needs. */
export function openFont(role: FontRole): Font[] {
  // Each of these files holds one font, not a collection.
  return FILES[role].map((file) => create(readFileSync(resolve(file))) as Font);
}

/** Letters that styles/fonts.css borrows from the other font, because Alegreya never had them. */
const BORROWED: Record<FontRole, number[]> = { text: [0x46c, 0x46d], heading: [] };

/** Characters of the text that the font can not draw. White space needs no picture. */
export function missingCharacters(role: FontRole, text: string): string[] {
  const points = [...openFont(role).flatMap((font) => font.characterSet), ...BORROWED[role]];
  const known = new Set(points.map((point) => String.fromCodePoint(point)));
  return [...new Set(text.normalize('NFC'))].filter(
    (character) => !/\s/u.test(character) && !known.has(character),
  );
}
