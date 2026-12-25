import { readFileSync } from 'node:fs';
import type { Catalogue, CatalogueAbroad } from '@rodnapamet/domain';
import { MAP_COLOUR } from '@rodnapamet/ui/map-look';
import { describe, expect, it } from 'vitest';
import bg from '../messages/bg.json' with { type: 'json' };
import en from '../messages/en.json' with { type: 'json' };

const LIST = new URL('../../../packages/db/data/places.json', import.meta.url);
const ABROAD = new URL('../../../packages/db/data/places-abroad.json', import.meta.url);
const { regions } = JSON.parse(readFileSync(LIST, 'utf8')) as Catalogue;
const { lands } = JSON.parse(readFileSync(ABROAD, 'utf8')) as CatalogueAbroad;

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

it('has a page for each land beyond the borders, with its name from the list', () => {
  const names = Object.fromEntries(lands.map(({ id, name }) => [id, name]));
  const namesLatin = Object.fromEntries(lands.map(({ id, nameLatin }) => [id, nameLatin]));
  expect(bg.lands).toEqual(names);
  expect(en.lands).toEqual(namesLatin);
});

describe('the still map', () => {
  const pictures = [
    ...regions.map(({ slug }) => `region/${slug}`),
    ...lands.map(({ id }) => `land/${id}`),
  ];

  it.each(pictures)('of %s is there, in the colours of the site', (name) => {
    const file = new URL(`../public/map/still/${name}.svg`, import.meta.url);
    const colours = readFileSync(file, 'utf8').match(/#[\da-f]{3,8}/giu) ?? [];
    expect(colours).toContain(MAP_COLOUR.water);
    expect(Object.values(MAP_COLOUR)).toEqual(expect.arrayContaining(colours));
  });
});
