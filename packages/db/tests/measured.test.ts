import { trace } from '@opentelemetry/api';
import { expect, it, vi } from 'vitest';
import { measured } from '../src/index.ts';

it('does the work where nobody measures', async () => {
  await expect(measured('database', () => Promise.resolve(7))).resolves.toBe(7);
  await expect(
    measured('storage', () => Promise.reject(new RangeError('too far'))),
  ).rejects.toThrow('too far');
});

it.each(['done', 'broken'])('says when work that is %s has ended', async (how) => {
  const span = trace.wrapSpanContext({
    traceId: '1'.repeat(32),
    spanId: '2'.repeat(16),
    traceFlags: 0,
  });
  const end = vi.spyOn(span, 'end');
  const start = vi.fn((_: string, work: (given: typeof span) => unknown) => work(span));
  vi.spyOn(trace, 'getTracer').mockReturnValue({
    startActiveSpan: start,
    startSpan: () => span,
  } as never);

  const work = vi.fn(() => {
    expect(end).not.toHaveBeenCalled();
    return how === 'done' ? Promise.resolve() : Promise.reject(new Error(how));
  });
  await measured('database', work).catch(() => undefined);

  expect(start).toHaveBeenCalledExactlyOnceWith('database', expect.any(Function));
  expect(work).toHaveBeenCalledOnce();
  expect(end).toHaveBeenCalledOnce();
});
