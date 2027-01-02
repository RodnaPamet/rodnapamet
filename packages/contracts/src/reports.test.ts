import { describe, expect, it } from 'vitest';
import { objectToAnswer, openReceipt, sendReport } from './reports.ts';

const report = {
  id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b',
  item: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a80',
  kind: 'alive',
  explanation: 'Второто дете отляво е жена ми.\n\nТя е жива и не е съгласна.',
  language: 'bg',
  isTrue: true,
};
/** Has a valid check digit. It would belong to somebody born in 1875. */
const EGN = '7523169263';
const wrongFields = (changes: object) =>
  sendReport.body
    .safeParse({ ...report, ...changes })
    .error?.issues.map(({ path }) => path.join('.'));

describe('a report', () => {
  it('is taken as it was written, from somebody who does not say who they are', () => {
    expect(sendReport.body.parse(report)).toEqual(report);
  });

  it('may say who sends it and where to write to', () => {
    expect(
      sendReport.body.parse({ ...report, name: ' Ана Примерова ', email: 'Ana@Example.org' }),
    ).toEqual({ ...report, name: 'Ана Примерова', email: 'ana@example.org' });
  });

  it.each<[string, string, object]>([
    ['about nothing', 'item', { item: '' }],
    ['about something that is not in our list', 'kind', { kind: 'ugly' }],
    ['without a word about it', 'explanation', { explanation: ' не е тя   ' }],
    ['with an ЕГН in the text', 'explanation', { explanation: `Тя е с номер ${EGN}.` }],
    ['with an ЕГН in the name', 'name', { name: `Ана ${EGN}` }],
    ['with an empty name', 'name', { name: ' ' }],
    ['with an address to which nobody can write', 'email', { email: 'Ана' }],
    ['by somebody who does not say that it is true', 'isTrue', { isTrue: false }],
  ])('is refused %s', (_name, field, changes) => {
    expect(new Set(wrongFields(changes))).toEqual(new Set([field]));
  });
});

it('is found again only with something that looks like one of our links', () => {
  const opens = (token: string) => openReceipt.body.safeParse({ token }).success;
  expect(opens('a'.repeat(64))).toBe(true);
  expect(opens('a'.repeat(63))).toBe(false);
  expect(opens(`${'a'.repeat(63)}/`)).toBe(false);
});

describe('an objection to our answer', () => {
  const token = 'a'.repeat(64);
  const takes = (objection: string) => objectToAnswer.body.safeParse({ token, objection }).success;

  it('says why, in a few words or many', () => {
    expect(takes('Не е вярно, там съм роден.')).toBe(true);
    expect(takes('Не!')).toBe(false);
    expect(takes('а'.repeat(2001))).toBe(false);
  });

  it('holds no ЕГН', () => {
    expect(takes(`Тя е с номер ${EGN}.`)).toBe(false);
  });
});
