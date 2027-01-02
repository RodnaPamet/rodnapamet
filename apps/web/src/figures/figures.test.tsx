// @vitest-environment jsdom
import { FIGURES } from '@rodnapamet/domain';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { screen } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import CarePage from '../../app/[locale]/kak-pazim-arhiva/page.tsx';
import { addresses, alert, answer, press, startAfresh } from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';

beforeEach(startAfresh);

const YEARS = [
  { year: 2028, figures: { 'report.alive': 12, seal: 1 } },
  { year: 2027, figures: { 'report.alive': 4 } },
];
/** What stands beside a figure, for each year that has it. */
const counted = (name: string) =>
  screen.getAllByText(name).map(({ nextElementSibling }) => nextElementSibling?.textContent);

it('every figure of every year is there, also what never happened', async () => {
  answer(200, { years: YEARS });
  show(<CarePage />);
  await screen.findByRole('heading', { level: 3, name: '2028 г.' });
  expect(addresses()).toEqual(['/api/v1/figures']);
  expect(counted('Сигнали, че човек е жив')).toEqual(['12', '4']);
  expect(counted('Запечатани за полицията')).toEqual(['1', '0']);
  expect(screen.getAllByRole('term')).toHaveLength(2 * FIGURES.length);
  expect(await accessibilityProblems(document.body)).toEqual([]);
});

it('before the first year is over it says when the figures come', async () => {
  answer(200, { years: [] });
  show(<CarePage />, 'en');
  expect(await screen.findByText('The first figures will be here in January 2028.')).toBeTruthy();
});

it('one can ask again when they have not come', async () => {
  answer(500);
  show(<CarePage />);
  expect(await alert()).toBe('Не успяхме да прочетем числата.');
  answer(200, { years: YEARS });
  press('Опитайте пак');
  await screen.findByText('2027 г.');
});
