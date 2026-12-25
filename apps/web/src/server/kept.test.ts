import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { kept } from './kept.ts';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

it('asks once for everybody who comes meanwhile, and again only after a while', async () => {
  const work = vi.fn().mockResolvedValueOnce('old').mockResolvedValue('new');
  const ask = kept(work, { milliseconds: 1000, longest: 3000, onProblem: vi.fn() });

  expect(await Promise.all([ask(), ask()])).toEqual(['old', 'old']);
  vi.advanceTimersByTime(999);
  expect(await ask()).toBe('old');
  expect(work).toHaveBeenCalledOnce();

  vi.advanceTimersByTime(1);
  // Nobody waits for the new answer.
  expect(await Promise.all([ask(), ask()])).toEqual(['old', 'old']);
  await vi.advanceTimersByTimeAsync(0);
  expect(await ask()).toBe('new');
  expect(work).toHaveBeenCalledTimes(2);
});

it('keeps the answer from before when there is no new one, and tells of the problem once', async () => {
  const work = vi.fn().mockResolvedValueOnce('old').mockRejectedValue('away');
  const onProblem = vi.fn();
  const ask = kept(work, { milliseconds: 1000, longest: 3000, onProblem });
  await ask();
  vi.advanceTimersByTime(1000);

  expect(await Promise.all([ask(), ask()])).toEqual(['old', 'old']);
  await vi.advanceTimersByTimeAsync(0);
  expect(onProblem.mock.calls).toEqual([['away']]);
  expect(await ask()).toBe('old');
  expect(work).toHaveBeenCalledTimes(3);
});

it('tells whoever asks when there has never been an answer, and tries again for the next one', async () => {
  const work = vi.fn().mockRejectedValueOnce(new Error('away')).mockResolvedValue('here');
  const ask = kept(work, { milliseconds: 1000, longest: 3000, onProblem: vi.fn() });
  await expect(ask()).rejects.toThrow('away');
  expect(await ask()).toBe('here');
});

it('lets people wait for a new answer when the old one is very old', async () => {
  const work = vi.fn().mockResolvedValueOnce('old').mockResolvedValue('new');
  const ask = kept(work, { milliseconds: 1000, longest: 3000, onProblem: vi.fn() });
  await ask();

  vi.advanceTimersByTime(3000);
  expect(await Promise.all([ask(), ask()])).toEqual(['new', 'new']);
  expect(work).toHaveBeenCalledTimes(2);
});

it('gives even a very old answer when there is no new one', async () => {
  const work = vi.fn().mockResolvedValueOnce('old').mockRejectedValue('away');
  const onProblem = vi.fn();
  const ask = kept(work, { milliseconds: 1000, longest: 3000, onProblem });
  await ask();

  vi.advanceTimersByTime(3000);
  expect(await Promise.all([ask(), ask()])).toEqual(['old', 'old']);
  expect(onProblem.mock.calls).toEqual([['away']]);
});
