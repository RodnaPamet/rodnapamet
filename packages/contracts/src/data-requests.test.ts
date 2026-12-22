import { describe, expect, it } from 'vitest';
import { confirmDataRequest, sendDataRequest } from './data-requests.ts';

const request = {
  id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b',
  name: 'Ана Примерова',
  email: 'ana@example.org',
  language: 'bg',
  subject: 'deceased',
  personName: 'Борис Примеров',
  wish: 'copy',
  details: 'Дядо ми.\n\nСнимката е от Копривщица.',
};
/** Has a valid check digit. It would belong to somebody born in 1875. */
const EGN = '7523169263';
const wrongFields = (changes: object) =>
  sendDataRequest.body
    .safeParse({ ...request, ...changes })
    .error?.issues.map(({ path }) => path.join('.'));

describe('a request about personal data', () => {
  it('is taken as it was written', () => {
    expect(sendDataRequest.body.parse(request)).toEqual(request);
  });

  it('names nobody if it is about whoever asks', () => {
    expect(wrongFields({ subject: 'self', personName: undefined })).toBeUndefined();
    expect(wrongFields({ subject: 'self' })).toEqual(['personName']);
  });

  it.each<[string, string, object]>([
    ['about somebody without a name', 'personName', { personName: undefined }],
    ['with an ЕГН in that name', 'personName', { personName: `Борис ${EGN}` }],
    ['with an ЕГН in the name of whoever asks', 'name', { name: `Ана ${EGN}` }],
    ['with an ЕГН in the text', 'details', { details: `Той е ${EGN}.` }],
    ['without a text', 'details', { details: ' ' }],
    ['without an address', 'email', { email: 'Ана' }],
    ['about something that we do not do', 'wish', { wish: 'sell' }],
    ['about nobody', 'subject', { subject: '' }],
  ])('is refused %s', (_name, field, changes) => {
    expect(new Set(wrongFields(changes))).toEqual(new Set([field]));
  });
});

it('is confirmed only with something that looks like one of our links', () => {
  const { body } = confirmDataRequest;
  expect(body.safeParse({ token: 'a'.repeat(64) }).success).toBe(true);
  expect(body.safeParse({ token: 'a'.repeat(63) }).success).toBe(false);
});
