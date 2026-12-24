import { describe, expect, it } from 'vitest';
import { correctAge, findMember, listActs, openMember } from './staff.ts';

const ID = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b';
/** Has a valid check digit. It would belong to somebody born in 1875. */
const EGN = '7523169263';

const isOpening = (opening: object) => openMember.body.safeParse(opening).success;
const isReason = (reason: string) => isOpening({ purpose: 'help', reason });

describe('the reason for opening an account', () => {
  it.each([
    'Не може да влезе, писа ни (3F2A-91BC)',
    'Искане 3F2A-91BC от 22.12.2026, проверяваме отговора',
    `Свързан с профил ${ID}`,
    'Съобщение от 2026-12-22 14:35, трета жалба за 7 дни',
  ])('can be "%s"', (reason) => {
    expect(isReason(reason)).toBe(true);
  });

  it.each<[string, string]>([
    ['left out', ''],
    ['only spaces', ' '.repeat(20)],
    ['too short to say something', 'помощ'],
    ['longer than a line or two', 'а'.repeat(201)],
    ['an address', 'Писа ни от ana@example.org днес'],
    ['a telephone', 'Обади се от 0888 123 456 днес'],
    ['a telephone as people abroad write it', 'Обади се от +359 (88) 812-34-56 днес'],
    ['a telephone in one word', 'Обади се от 00359888123456 днес'],
    ['an ЕГН', `Каза, че е ${EGN} и пита`],
  ])('is refused if it is %s', (_name, reason) => {
    expect(isReason(reason)).toBe(false);
  });

  it('comes with one of our purposes', () => {
    const reason = 'Не може да влезе, писа ни';
    expect(isOpening({ reason })).toBe(false);
    expect(isOpening({ purpose: 'curiosity', reason })).toBe(false);
    expect(isOpening({ purpose: 'help' })).toBe(false);
  });
});

describe('an account is found', () => {
  const find = (wish: object) => findMember.body.safeParse(wish).data;

  it('by its address, telephone or number', () => {
    expect(find({ by: 'email', email: 'Ana@Example.org' })).toBeDefined();
    expect(find({ by: 'phone', phone: '0888 123 456' })).toEqual({
      by: 'phone',
      phone: '+359888123456',
    });
    expect(find({ by: 'id', id: ID })).toEqual({ by: 'id', id: ID });
  });

  it('by nothing else, and not by a part', () => {
    expect(find({ by: 'name', name: 'Ана Примерова' })).toBeUndefined();
    expect(find({ by: 'email', email: '@example.org' })).toBeUndefined();
    expect(find({ by: 'phone', phone: '0888' })).toBeUndefined();
    expect(find({ by: 'email', phone: '0888 123 456' })).toBeUndefined();
  });
});

it('the record is asked for by the number of an account, not by a name', () => {
  const isWish = (query: object) => listActs.query.safeParse(query).success;
  expect(isWish({})).toBe(true);
  expect(isWish({ to: ID, by: ID })).toBe(true);
  expect(isWish({ to: 'Ана' })).toBe(false);
});

describe('a corrected age', () => {
  const isTaken = (body: object) => correctAge.body.safeParse(body).success;
  const reason = 'Сбърка годината, писа ни';

  it('is a day with a reason', () => {
    expect(isTaken({ bornOn: '1950-05-24', reason })).toBe(true);
  });

  it.each<[string, object]>([
    ['a day that does not exist', { bornOn: '1950-02-30', reason }],
    ['a day written another way', { bornOn: '24.05.1950', reason }],
    ['no day', { reason }],
    ['no reason', { bornOn: '1950-05-24' }],
    ['an ЕГН in the reason', { bornOn: '1950-05-24', reason: `Каза, че е ${EGN} и пита` }],
  ])('is not %s', (_name, body) => {
    expect(isTaken(body)).toBe(false);
  });
});
