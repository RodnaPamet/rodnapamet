import type { CountryAbroad } from '../places/abroad.ts';

/** What people write to say in which country a place lies. */
export const COUNTRY_NAMES: Readonly<Record<'BG' | CountryAbroad, readonly string[]>> = {
  AL: ['Албания', 'Albania'],
  BG: ['България', 'Bulgaria'],
  GR: ['Гърция', 'Greece'],
  MD: ['Молдова', 'Молдавия', 'Moldova'],
  MK: ['Северна Македония', 'North Macedonia'],
  RO: ['Румъния', 'Romania'],
  RS: ['Сърбия', 'Serbia'],
  TR: ['Турция', 'Turkey', 'Türkiye'],
  UA: ['Украйна', 'Ukraine'],
};
