import { expect, it } from 'vitest';
import {
  applyForStewardship,
  decideStewardApplication,
  dismissSteward,
  listStewardApplications,
} from './stewards.ts';

const WHY = 'Родена съм тук и познавам всички стари семейства.';
const EGN = '7523169263';
const ID = '0b9ff1a2-5c0e-4a3b-9d57-0a4d5e6f7a81';

const isWish = (wish: object) =>
  applyForStewardship.body.safeParse({ why: WHY, shownAs: null, ...wish }).success;

it('takes why somebody wants to look after a place, and a name for its page if they want one', () => {
  expect(applyForStewardship.params.safeParse({ settlement: '12' }).success).toBe(true);
  expect(applyForStewardship.params.safeParse({ settlement: 'belitsa-12' }).success).toBe(false);
  expect(isWish({})).toBe(true);
  expect(isWish({ shownAs: 'Донка Примерова, учителка' })).toBe(true);
  expect(isWish({ why: 'Искам.' })).toBe(false);
  expect(isWish({ why: 'а'.repeat(501) })).toBe(false);
  for (const shownAs of ['', 'Д', 'Д'.repeat(101), undefined]) {
    expect(isWish({ shownAs }), shownAs).toBe(false);
  }
});

it('takes the number of a person in no text', () => {
  expect(isWish({ why: `${WHY} Аз съм ${EGN}.` })).toBe(false);
  expect(isWish({ shownAs: `Донка ${EGN}` })).toBe(false);
});

it('wants a reason from whoever says no', () => {
  const isDecision = (decision: object) =>
    decideStewardApplication.body.safeParse(decision).success;
  expect(isDecision({ decision: 'accept' })).toBe(true);
  expect(isDecision({ decision: 'decline', reason: 'Вече има двама пазители.' })).toBe(true);
  expect(isDecision({ decision: 'decline' })).toBe(false);
  expect(isDecision({ decision: 'decline', reason: 'Не.' })).toBe(false);
});

it('names a steward by their number and that of the settlement', () => {
  const isSteward = (params: object) => dismissSteward.params.safeParse(params).success;
  expect(isSteward({ id: ID, settlement: '12' })).toBe(true);
  expect(isSteward({ id: ID, settlement: '' })).toBe(false);
  expect(isSteward({ id: 'donka', settlement: '12' })).toBe(false);
  expect(listStewardApplications.query.safeParse({ after: ID }).success).toBe(true);
  expect(listStewardApplications.query.safeParse({ after: '1' }).success).toBe(false);
});
