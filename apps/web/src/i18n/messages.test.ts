import { missingCharacters } from '@rodnapamet/ui/testing';
import { expect, it } from 'vitest';
import { MESSAGES } from './messages.ts';
import { routing } from './routing.ts';

/** All texts with their keys, as in "menu.label". */
function texts(value: object, prefix = ''): [string, string][] {
  return Object.entries(value).flatMap(([key, inner]: [string, string | object]) =>
    typeof inner === 'string'
      ? [[prefix + key, inner] as [string, string]]
      : texts(inner, `${prefix}${key}.`),
  );
}

it.each(routing.locales)('both fonts can draw every text in %s', (locale) => {
  const everything = texts(MESSAGES[locale])
    .map(([, text]) => text)
    .join('');
  expect(missingCharacters('text', everything)).toEqual([]);
  // Headings are drawn in the other font, and any text may become one.
  expect(missingCharacters('heading', everything)).toEqual([]);
});

/** The first site was written as before 1945. Only its logo still is. */
it('is written in the Bulgarian of today', () => {
  const old = texts(MESSAGES.bg).filter(([, text]) => /[ѣѫѭ]|[ъь](?!\p{L})/iu.test(text));
  expect(old).toEqual([]);
});
