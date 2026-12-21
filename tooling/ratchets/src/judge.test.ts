import { describe, expect, it } from 'vitest';
import type { Baseline, Exemption } from './baseline.ts';
import { judge } from './judge.ts';
import type { Finding } from './rule.ts';

const TODAY = new Date('2027-01-20');
const finding = (excerpt: string): Finding => ({ file: 'src/a.ts', line: 3, excerpt });
const baseline = (extra: Partial<Baseline> = {}): Baseline => ({
  allowed: 0,
  exemptions: [],
  ...extra,
});
const exemption = (excerpt: string, expires = '2027-06-01'): Exemption => ({
  file: 'src/a.ts',
  excerpt,
  reason: 'A reason long enough to be useful.',
  expires,
});

describe('judge', () => {
  it('passes a clean rule', () => {
    expect(judge({ inspected: 4, findings: [] }, baseline(), baseline(), TODAY)).toEqual({
      count: 0,
      problems: [],
      notices: [],
    });
  });

  it('fails on one finding too many and lists where', () => {
    const verdict = judge(
      { inspected: 4, findings: [finding('x: any')] },
      baseline(),
      undefined,
      TODAY,
    );
    expect(verdict.problems).toEqual(['1 found, 0 allowed:', '  src/a.ts:3  x: any']);
  });

  it('accepts the old count but not a higher limit', () => {
    const found = { inspected: 4, findings: [finding('a'), finding('b')] };
    expect(
      judge(found, baseline({ allowed: 2 }), baseline({ allowed: 2 }), TODAY).problems,
    ).toEqual([]);
    expect(
      judge(found, baseline({ allowed: 2 }), baseline({ allowed: 1 }), TODAY).problems,
    ).toEqual(['allowed count rose from 1 to 2.']);
  });

  it('points out an improvement', () => {
    const verdict = judge(
      { inspected: 4, findings: [] },
      baseline({ allowed: 2 }),
      undefined,
      TODAY,
    );
    expect(verdict.problems).toEqual([]);
    expect(verdict.notices).toEqual(['only 0 left, so "allowed" can fall from 2.']);
  });

  it('fails when it had nothing to inspect, unless that is expected', () => {
    const nothing = { inspected: 0, findings: [] };
    expect(judge(nothing, baseline(), undefined, TODAY).problems).toHaveLength(1);
    expect(judge(nothing, baseline({ pending: '2.1' }), undefined, TODAY).problems).toEqual([]);
    const something = { inspected: 1, findings: [] };
    expect(judge(something, baseline({ pending: '2.1' }), undefined, TODAY).problems).toEqual([
      'found 1 to inspect, so "pending" must be removed.',
    ]);
  });

  it('lets one exemption cover one finding, not the same one twice', () => {
    const found = { inspected: 4, findings: [finding('a'), finding('a'), finding('b')] };
    const verdict = judge(found, baseline({ exemptions: [exemption('a')] }), undefined, TODAY);
    expect(verdict.count).toBe(2);
  });

  it('refuses an exemption that covers nothing', () => {
    const verdict = judge(
      { inspected: 4, findings: [] },
      baseline({ exemptions: [exemption('a')] }),
      undefined,
      TODAY,
    );
    expect(verdict.problems[0]).toContain('matches nothing and must be removed');
  });

  it.each([
    ['2027-01-20', 0, 0],
    ['2027-01-19', 0, 1],
    ['2027-01-06', 0, 1],
    ['2027-01-05', 1, 0],
  ])('treats an exemption that ended on %s fairly', (expires, problems, notices) => {
    const verdict = judge(
      { inspected: 4, findings: [finding('a')] },
      baseline({ exemptions: [exemption('a', expires)] }),
      undefined,
      TODAY,
    );
    expect(verdict.problems).toHaveLength(problems);
    expect(verdict.notices).toHaveLength(notices);
  });
});
