import { describe, expect, it } from 'vitest';
import { hidesAtOnce, REPORT_KINDS, REPORT_WORDS } from './report.ts';

describe('a report about an item', () => {
  it('hides it at once only when somebody in it is alive', () => {
    expect(REPORT_KINDS.filter(hidesAtOnce)).toEqual(['alive']);
  });

  it('is explained in a few words, or in a page of them', () => {
    expect(REPORT_WORDS).toEqual({ min: 10, max: 2000 });
  });
});
