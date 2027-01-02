// @vitest-environment jsdom
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { screen } from '@testing-library/react';
import { beforeEach, expect, test } from 'vitest';
import Page from '../../app/[locale]/spri-izvestiyata/page.tsx';
import { alert, answer, answers, asked, press, startAfresh } from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';

const TOKEN = 'b'.repeat(64);

beforeEach(startAfresh);

test('one press ends the letters, without signing in', async () => {
  location.hash = TOKEN;
  const { container } = show(<Page />);
  expect(await accessibilityProblems(container)).toEqual([]);
  // Opening the page alone ends nothing: programs open links too.
  expect(answers).not.toHaveBeenCalled();
  answer(200);
  press('Спри писмата');
  const done = await screen.findByText(/^Спряхме писмата\./u);
  expect(document.activeElement?.contains(done)).toBe(true);
  expect(asked()).toEqual([`POST /api/v1/notifications/stop?token=${TOKEN}`]);
  const again = screen.getByRole('link', { name: 'Известия' });
  expect(again.getAttribute('href')).toBe('/moyat-profil/izvestiya');
});

test('it speaks English too', async () => {
  location.hash = TOKEN;
  show(<Page />, 'en');
  answer(404);
  press('Stop the letters');
  expect(await alert()).toMatch(/^This link is no longer valid\./u);
  const own = screen.getByRole('link', { name: 'Notifications' });
  expect(own.getAttribute('href')).toBe('/en/my-profile/notifications');
});

test('without a link there is nothing to press', async () => {
  show(<Page />);
  expect(await alert()).toMatch(/връзката от писмото/u);
  expect(screen.queryByRole('form')).toBeNull();
});

test.each([
  [404, /^Тази връзка вече не важи/u],
  [429, /^Опитите станаха твърде много/u],
  [500, /^Нещо се обърка/u],
])('it says what is wrong when the server answers %i', async (status, words) => {
  location.hash = TOKEN;
  show(<Page />);
  answer(status);
  press('Спри писмата');
  expect(await alert()).toMatch(words);
  expect(screen.getByRole('button', { name: 'Спри писмата' })).toBeDefined();
});

test('a second press while the first one travels does nothing', () => {
  location.hash = TOKEN;
  answers.mockReturnValue(new Promise(() => undefined));
  show(<Page />);
  press('Спри писмата');
  press('Един момент…');
  expect(answers).toHaveBeenCalledTimes(1);
});
