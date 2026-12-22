import { createHash } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { beginningOfHash, isSolved, solveTask } from './task.ts';

const hashOf = (text: string) => createHash('sha256').update(text).digest();

it('hashes a short text of any length like everybody else', () => {
  for (let length = 0; length <= 55; length++) {
    const text = 'Task-7_z'.repeat(7).slice(0, length);
    expect(beginningOfHash(text), text).toBe(hashOf(text).readInt32BE());
  }
});

it('finds a number that makes the hash begin with so many zeros', async () => {
  const challenge = 'c'.repeat(39);
  const answer = await solveTask({ challenge, zeros: 9 });
  expect(answer).toMatch(/^c{39}\.\d+$/u);
  expect(hashOf(answer).readUInt16BE()).toBeLessThan(2 ** 7);
  expect(isSolved(answer, 9)).toBe(true);
});

it('knows an answer that is good only for an easier task', () => {
  const zeros = Math.clz32(hashOf('abc').readInt32BE());
  expect(isSolved('abc', zeros)).toBe(true);
  expect(isSolved('abc', zeros + 1)).toBe(false);
});

it('lets the device do other things in between', async () => {
  const timer = vi.spyOn(globalThis, 'setTimeout');
  const clock = vi.spyOn(Date, 'now');
  // Each look at the clock is 10 ms later, so after the second one it is time for a pause.
  let time = 0;
  clock.mockImplementation(() => (time += 10));
  const { challenge, zeros } = { challenge: 'd'.repeat(39), zeros: 11 };
  const answer = await solveTask({ challenge, zeros });
  expect(isSolved(answer, zeros)).toBe(true);
  expect(Number(answer.split('.')[1])).toBeGreaterThan(200);
  expect(timer).toHaveBeenCalled();
  vi.restoreAllMocks();
});
