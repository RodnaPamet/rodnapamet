import { describe, expect, it } from 'vitest';
import { CONTACT_LIMITS, sendContactMessage } from './contact.ts';

const message = {
  id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b',
  name: 'Ана Примерова',
  email: 'ana@example.org',
  text: 'Здравейте!\n\nИскам да помогна.',
  language: 'bg',
};
/** Has a valid check digit. It would belong to somebody born in 1875. */
const EGN = '7523169263';
const wrongFields = (changes: object) =>
  sendContactMessage.body
    .safeParse({ ...message, ...changes })
    .error?.issues.map(({ path }) => path.join('.'));

describe('a message to us', () => {
  it('is taken as it was written, without empty space around it', () => {
    const given = { ...message, name: ' Ана Примерова ', email: ' Ana@Example.org ' };
    expect(sendContactMessage.body.parse(given)).toEqual(message);
  });

  it('may be as long as the page says', () => {
    const longest = {
      name: 'я'.repeat(CONTACT_LIMITS.name),
      text: 'я'.repeat(CONTACT_LIMITS.text),
    };
    expect(wrongFields(longest)).toBeUndefined();
  });

  it.each<[string, string, object]>([
    ['without a name', 'name', { name: ' ' }],
    ['with a name of two lines', 'name', { name: 'Ана\nИван' }],
    ['with a name of two lines, written in another way', 'name', { name: 'Ана\u2028Иван' }],
    ['with too long a name', 'name', { name: 'я'.repeat(CONTACT_LIMITS.name + 1) }],
    ['with an ЕГН in the name', 'name', { name: `Ана ${EGN}` }],
    ['without an address', 'email', { email: '' }],
    ['with two addresses', 'email', { email: 'a@example.org, b@example.org' }],
    ['without a text', 'text', { text: '\n' }],
    ['with too long a text', 'text', { text: 'я'.repeat(CONTACT_LIMITS.text + 1) }],
    ['with a sign that no database keeps', 'text', { text: 'a\u0000b' }],
    ['with an ЕГН in the text', 'text', { text: `Аз съм ${EGN}.` }],
    ['in a language that we do not have', 'language', { language: 'de' }],
    ['without an id', 'id', { id: '' }],
  ])('is refused %s', (_name, field, changes) => {
    expect(new Set(wrongFields(changes))).toEqual(new Set([field]));
  });
});
