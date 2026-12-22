import { describe, expect, it } from 'vitest';
import { isEmailAddress } from './address.ts';

const label = 'a'.repeat(63);
const longest = `${'a'.repeat(62)}@${label}.${label}.${label}`;

describe('an address', () => {
  it.each([
    'a@example.org',
    'first.last+tag@mail.example.org',
    'поща@пример.бг',
    'a@xn--e1a4c.eu',
    `${'a'.repeat(64)}@b.eu`,
    longest,
  ])('may be %s', (address) => {
    expect(isEmailAddress(address)).toBe(true);
  });

  it.each([
    '',
    'example.org',
    '@example.org',
    'a@localhost',
    'a@example.o',
    'a@b@example.org',
    'a b@example.org',
    'a@example.org, b@example.org',
    'A <a@example.org>',
    'a@example.org\r\nBcc: b@example.org',
    'a@exam_ple.org',
    `a@${label}a.eu`,
    `${'a'.repeat(65)}@b.eu`,
    `a${longest}`,
  ])('is not %s', (address) => {
    expect(isEmailAddress(address)).toBe(false);
  });
});
