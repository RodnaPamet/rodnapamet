import { describe, expect, it } from 'vitest';
import { findConsents, giveConsent, openSlip, takeBackWithSlip } from './consents.ts';

const ID = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b';
const NEWS = { id: ID, purpose: 'news', textVersion: 1, language: 'bg' };

describe('a consent by a tap', () => {
  it('names one purpose and the text that was read', () => {
    expect(giveConsent.body.parse(NEWS)).toEqual(NEWS);
  });

  it.each([
    // Those are given for one photo or recording, which this request does not name.
    ['for a photo', { purpose: 'photo' }],
    ['for everything', { purpose: 'everything' }],
    ['to no text', { textVersion: 0 }],
    ['to half a text', { textVersion: 1.5 }],
    ['in a language that we do not have', { language: 'de' }],
  ])('is refused %s', (_, changes) => {
    expect(giveConsent.body.safeParse({ ...NEWS, ...changes }).success).toBe(false);
  });
});

describe('the code on a slip', () => {
  it.each(['123456789012', '1234 5678 9012', ' 1234-5678-9012 '])('is read from "%s"', (code) => {
    expect(openSlip.body.parse({ code })).toEqual({ code: '123456789012' });
    expect(takeBackWithSlip.body.parse({ code, consent: ID })).toEqual({
      code: '123456789012',
      consent: ID,
    });
  });

  it.each(['', '1234 5678 901', '1234 5678 9012 3', 'АБВГ 5678 9012'])('is not "%s"', (code) => {
    expect(openSlip.body.safeParse({ code }).success).toBe(false);
  });
});

describe('what a caller has agreed to', () => {
  const reason = 'Обади се днес, иска да си оттегли съгласието';
  const find = (wish: object) => findConsents.body.safeParse(wish).data;

  it('is found by a code, an address, a number or an account', () => {
    expect(find({ by: 'code', code: '1234 5678 9012', reason })).toEqual({
      by: 'code',
      code: '123456789012',
      reason,
    });
    expect(find({ by: 'phone', phone: '088 123 4567', reason })).toMatchObject({
      phone: '+359881234567',
    });
    expect(find({ by: 'email', email: 'ana@example.org', reason })).toBeDefined();
    expect(find({ by: 'id', id: ID, reason })).toBeDefined();
  });

  it('is not found without a reason, or with one that says who called', () => {
    expect(find({ by: 'id', id: ID })).toBeUndefined();
    expect(find({ by: 'id', id: ID, reason: 'помощ' })).toBeUndefined();
    expect(find({ by: 'id', id: ID, reason: 'Обади се от 0888 123 456 днес' })).toBeUndefined();
  });
});
