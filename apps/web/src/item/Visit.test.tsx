// @vitest-environment jsdom
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { answer, answers, asked, startAfresh } from '../../tests/answers.ts';
import { Visit } from './Visit.tsx';

const TO = '/api/v1/archive/items/1/visits';
const turn = (state: DocumentVisibilityState) => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
};
const seconds = (count: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(count * 1000);
  });

beforeEach(() => {
  startAfresh();
  vi.useFakeTimers();
  turn('visible');
});
afterEach(() => {
  vi.useRealTimers();
});

test('counts somebody who has looked at the page for five seconds, once', async () => {
  answer(200);
  render(<Visit to={TO} />);
  await seconds(4);
  expect(answers).not.toHaveBeenCalled();
  await seconds(2);
  // And nothing goes along that says who it was.
  expect(asked()).toEqual([`POST ${TO}`]);
  turn('hidden');
  turn('visible');
  await seconds(60);
  expect(answers).toHaveBeenCalledOnce();
});

test('does not count a page that nobody has in front of them', async () => {
  turn('hidden');
  render(<Visit to={TO} />);
  await seconds(60);
  turn('visible');
  await seconds(3);
  turn('hidden');
  await seconds(60);
  expect(answers).not.toHaveBeenCalled();
  answer(200);
  turn('visible');
  await seconds(6);
  expect(answers).toHaveBeenCalledOnce();
});

test('does not count whoever leaves at once', async () => {
  const { unmount } = render(<Visit to={TO} />);
  await seconds(3);
  unmount();
  turn('visible');
  await seconds(60);
  expect(answers).not.toHaveBeenCalled();
});

test('bothers nobody if it can not be counted', async () => {
  answers.mockRejectedValueOnce(new TypeError('offline'));
  render(<Visit to={TO} />);
  await seconds(6);
  expect(answers).toHaveBeenCalledOnce();
});
