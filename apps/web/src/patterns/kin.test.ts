import { expect, it } from 'vitest';
import { kinOf } from './kin.ts';

const FAMILIES = [
  { parents: ['grandfather', 'grandmother'], children: ['aunt', 'mother'] },
  { parents: ['father', 'mother'], children: ['me', 'brother'] },
];

it('finds the nearest relatives on both sides', () => {
  expect(kinOf('mother', FAMILIES)).toEqual({
    parents: ['grandfather', 'grandmother'],
    partners: ['father'],
    siblings: ['aunt'],
    children: ['me', 'brother'],
  });
});

it('says nothing about people it does not know', () => {
  expect(kinOf('stranger', FAMILIES)).toEqual({
    parents: [],
    partners: [],
    siblings: [],
    children: [],
  });
});
