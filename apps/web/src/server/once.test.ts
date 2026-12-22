import { expect, it, vi } from 'vitest';
import { once } from './once.ts';

it('works once, also when the answer is nothing', () => {
  const work = vi.fn((): string | undefined => undefined);
  const ask = once(work);
  expect(work).not.toHaveBeenCalled();

  expect([ask(), ask()]).toEqual([undefined, undefined]);
  expect(work).toHaveBeenCalledOnce();
});

it('tries again after a mistake', () => {
  const work = vi.fn().mockReturnValue('done');
  work.mockImplementationOnce(() => {
    throw new Error('away');
  });
  const ask = once(work);

  expect(ask).toThrow('away');
  expect(ask()).toBe('done');
});
