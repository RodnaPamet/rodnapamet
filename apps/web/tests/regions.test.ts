import { readFileSync } from 'node:fs';
import type { Catalogue } from '@rodnapamet/domain';
import { expect, it } from 'vitest';
import bg from '../messages/bg.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };

const LIST = new URL('../../../packages/db/data/places.json', import.meta.url);
const { regions } = JSON.parse(readFileSync(LIST, 'utf8')) as Catalogue;

it('has a page for each region in the list of places', () => {
  const inTheList = regions.map(({ slug }) => slug).sort();
  expect(Object.keys(bg.regions).sort()).toEqual(inTheList);
  expect(Object.keys(en.regions).sort()).toEqual(inTheList);
});

it('names the regions like the register, apart from the two around Sofia', () => {
  const other = regions.filter(
    ({ slug, name, nameLatin }) =>
      (bg.regions as Record<string, string>)[slug] !== name ||
      (en.regions as Record<string, string>)[slug] !== nameLatin,
  );
  expect(other.map(({ slug }) => slug)).toEqual(['sofia-oblast', 'sofia']);
});
