import { expect, it } from 'vitest';

import { VISITOR } from '../privacy/viewer.ts';
import { redactMentions } from '../visibility/redact.ts';
import { dublinCoreOf, type Described } from './dublin-core.ts';
import { ITEM_KINDS, RIGHTS } from './item.ts';
import { MENTION_ROLES, type Mention } from './mention.ts';

const address = 'https://www.rodnapamet.bg/arhiv/1';

const EMPTY: Described = {
  kind: 'photo',
  title: null,
  description: null,
  dated: null,
  date: null,
  institution: null,
  source: null,
  rights: null,
  language: null,
  address,
  places: [],
  mentions: [],
};

/** Somebody in each of the roles, with the role as the name. All of them were born long ago. */
const mentions = redactMentions(
  VISITOR,
  { contributor: 'ana', when: {} },
  MENTION_ROLES.map((role): Mention => ({
    id: role,
    role,
    name: role,
    declared: 'deceased',
    declaredBy: 'ana',
    confirmedBy: null,
    bornIn: 1880,
    diedIn: null,
    position: null,
  })),
  '2026-12-25',
);

it('everything that is known stands in the field that archives use for it', () => {
  const book: Described = {
    ...EMPTY,
    kind: 'book',
    title: 'Народни песни от Жеравна',
    description: 'С бележки на полето.',
    dated: 'преди войната',
    date: { edtf: '../1912', calendar: null },
    institution: 'Читалище',
    source: 'Печатница в Сливен',
    rights: 'expired',
    language: 'bg',
    places: ['Жеравна', 'Котел'],
    mentions,
  };
  expect(dublinCoreOf(book)).toEqual({
    title: ['Народни песни от Жеравна'],
    creator: ['made'],
    contributor: ['speaks'],
    subject: ['shown', 'named'],
    description: ['С бележки на полето.'],
    date: ['../1912', 'преди войната'],
    type: ['Text'],
    identifier: [address],
    source: ['Печатница в Сливен', 'Читалище'],
    language: ['bg'],
    coverage: ['Жеравна', 'Котел'],
    rights: ['https://creativecommons.org/publicdomain/mark/1.0/'],
  });
});

it('what nobody has told is left out', () => {
  expect(dublinCoreOf(EMPTY)).toEqual({ type: ['StillImage'], identifier: [address] });
});

it('every kind has a word of the DCMI list', () => {
  const types = ITEM_KINDS.map((kind) => dublinCoreOf({ ...EMPTY, kind }).type?.[0]);
  expect(types).toEqual(['StillImage', 'Collection', 'Text', 'Text', 'Sound', 'StillImage']);
});

it('every reason to show it has an address that machines know', () => {
  const rights = RIGHTS.map((one) => dublinCoreOf({ ...EMPTY, rights: one }).rights?.[0]);
  expect(rights).toEqual([
    'http://rightsstatements.org/vocab/InC/1.0/',
    'https://creativecommons.org/publicdomain/mark/1.0/',
    'http://rightsstatements.org/vocab/NKC/1.0/',
    'http://rightsstatements.org/vocab/InC/1.0/',
  ]);
});
