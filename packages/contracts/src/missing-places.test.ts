import { expect, it } from 'vitest';
import { decideMissingPlace, tellOfMissingPlace } from './missing-places.ts';

const EGN = '7523169263';
const HISTORY = 'Двайсет къщи край реката, напуснати около 1960 година.';
const WISH = {
  ...{ name: 'Долна махала', kind: 'hamlet', status: 'abandoned', near: '12' },
  ...{ point: null, history: null, source: 'Разказ на баба ми' },
};
const isWish = (wish: object) => tellOfMissingPlace.body.safeParse({ ...WISH, ...wish }).success;

it('takes what a member knows of a place', () => {
  expect(isWish({})).toBe(true);
  expect(isWish({ point: { latitude: 42.9, longitude: 25.5 }, history: HISTORY })).toBe(true);
});

it('refuses what is not complete', () => {
  for (const wrong of [
    ...[{ name: '' }, { name: 'а'.repeat(101) }, { kind: 'farm' }, { near: 'belitsa-12' }],
    ...[{ near: undefined }, { point: { latitude: 42.9 } }, { point: undefined }],
    ...[{ history: 'Къщи.' }, { source: '' }, { source: 'а'.repeat(301) }],
  ]) {
    expect(isWish(wrong), JSON.stringify(wrong)).toBe(false);
  }
});

it('takes no place that became a part of another one, because that one has a page', () => {
  expect(isWish({ status: 'merged' })).toBe(false);
  expect(isWish({ status: 'flooded' })).toBe(true);
});

it('takes the number of a person in no text', () => {
  expect(isWish({ name: `Махала ${EGN}` })).toBe(false);
  expect(isWish({ history: `${HISTORY} ${EGN}` })).toBe(false);
  expect(isWish({ source: `Баба ми, ${EGN}` })).toBe(false);
});

it('wants a reason from whoever declines a place', () => {
  const isDecision = (decision: object) => decideMissingPlace.body.safeParse(decision).success;
  expect(isDecision({ decision: 'accept' })).toBe(true);
  expect(isDecision({ decision: 'decline', reason: 'Това място вече има страница.' })).toBe(true);
  expect(isDecision({ decision: 'decline' })).toBe(false);
});
