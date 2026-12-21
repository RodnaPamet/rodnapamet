import { describe, expect, it } from 'vitest';
import { parseBaseline } from './baseline.ts';

const exemption = {
  file: 'src/a.ts',
  excerpt: 'a: any',
  reason: 'The library has no types until version 3.',
  expires: '2027-03-01',
};

describe('parseBaseline', () => {
  it('reads all parts', () => {
    expect(parseBaseline('{ "allowed": 0 }')).toEqual({ allowed: 0, exemptions: [] });
    const full = { allowed: 2, exemptions: [exemption], pending: '2.1' };
    expect(parseBaseline(JSON.stringify(full))).toEqual(full);
  });

  it.each([
    ['no count', {}, '"allowed" must be'],
    ['half a finding', { allowed: 0.5 }, '"allowed" must be'],
    ['a negative count', { allowed: -1 }, '"allowed" must be'],
    ['no file', { allowed: 0, exemptions: [{ ...exemption, file: '' }] }, 'a file and an excerpt'],
    ['no excerpt', { allowed: 0, exemptions: [{ ...exemption, excerpt: '' }] }, 'and an excerpt'],
    ['no reason', { allowed: 0, exemptions: [{ ...exemption, reason: '' }] }, 'written reason'],
    ['a weak reason', { allowed: 0, exemptions: [{ ...exemption, reason: 'later' }] }, 'written'],
    ['no expiry', { allowed: 0, exemptions: [{ ...exemption, expires: '' }] }, 'expiry date'],
    ['a vague expiry', { allowed: 0, exemptions: [{ ...exemption, expires: 'soon' }] }, 'expiry'],
  ])('refuses %s', (_name, value, message) => {
    expect(() => parseBaseline(JSON.stringify(value))).toThrow(message);
  });
});
