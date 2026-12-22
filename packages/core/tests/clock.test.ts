import { describe, expect, it } from 'vitest';
import { systemClock } from '../src/clock.ts';
import { testClock } from '../src/testing/index.ts';

describe.each([
  ['the clock of the computer', systemClock],
  ['the clock for tests', testClock()],
])('%s', (_, clock) => {
  it('tells a real time that does not run backwards', () => {
    const first = clock.now();
    const second = clock.now();

    expect(first.getTime()).toBeGreaterThan(Date.parse('2026-12-01'));
    expect(second.getTime()).toBeGreaterThanOrEqual(first.getTime());
  });

  it('hands out a time of its own, so nobody can turn the clock through it', () => {
    clock.now().setFullYear(1900);

    expect(clock.now().getFullYear()).toBeGreaterThan(2025);
  });
});

describe('the clock for tests', () => {
  it('stands still until it is moved', () => {
    const clock = testClock(new Date('2027-03-03T10:00:00Z'));
    clock.advance(90_000);

    expect(clock.now()).toEqual(new Date('2027-03-03T10:01:30Z'));
  });

  it('does not go back', () => {
    expect(() => {
      testClock().advance(-1);
    }).toThrow('Time does not go back.');
  });
});
