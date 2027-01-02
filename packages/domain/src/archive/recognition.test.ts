import { describe, expect, it } from 'vitest';
import { wrongOfRecognised } from './recognition.ts';

describe('the years of somebody whom a member recognises', () => {
  it('can be unknown', () => {
    expect(wrongOfRecognised({ bornIn: null, diedIn: null }, '2027-01-02')).toEqual([]);
  });

  it('are in order, and not in the future', () => {
    expect(wrongOfRecognised({ bornIn: 1890, diedIn: 1961 }, '2027-01-02')).toEqual([]);
    expect(wrongOfRecognised({ bornIn: 1961, diedIn: 1890 }, '2027-01-02')).toEqual(['diedIn']);
    expect(wrongOfRecognised({ bornIn: 2028, diedIn: null }, '2027-01-02')).toEqual(['bornIn']);
  });
});
