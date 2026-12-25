// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { rest, WITHOUT_CONNECTION } from './rest.ts';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

/** Begins to wait, and tells how it ended as soon as it has. */
function waiting(isOnline: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(isOnline);
  const [stop, over] = [new AbortController(), vi.fn()];
  void rest(4000, stop.signal).then(over);
  return { stop, over };
}

it('waits as long as it is told', async () => {
  const { over } = waiting(true);
  await vi.advanceTimersByTimeAsync(3999);
  expect(over).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(over).toHaveBeenCalledExactlyOnceWith(false);
});

it('waits for the connection, and does not quite believe that there is none', async () => {
  const back = waiting(false);
  await vi.advanceTimersByTimeAsync(5000);
  expect(back.over).not.toHaveBeenCalled();
  window.dispatchEvent(new Event('online'));
  await vi.advanceTimersByTimeAsync(0);
  expect(back.over).toHaveBeenCalledExactlyOnceWith(true);

  const { over } = waiting(false);
  await vi.advanceTimersByTimeAsync(WITHOUT_CONNECTION);
  expect(over).toHaveBeenCalledExactlyOnceWith(true);
});

it('waits no longer when somebody stops the file, or has done so before', async () => {
  const { stop, over } = waiting(true);
  stop.abort();
  await vi.advanceTimersByTimeAsync(0);
  expect(over).toHaveBeenCalledOnce();
  await expect(rest(4000, stop.signal)).resolves.toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});
