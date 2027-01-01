// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { accessibilityProblems } from '../testing/accessibility.ts';
import { Chapters, type Chapter } from './Chapters.tsx';

const HERB: Chapter = { part: 0, second: 0, name: 'Любимата ми билка е…', at: '0:00' };
const SONG: Chapter = { part: 1, second: 125, name: 'Запей!', at: 'Част 2, 2:05' };

it('names what one can hear and where it begins, marks what is heard now, and goes to what is chosen', async () => {
  const chosen = vi.fn<(chapter: Chapter) => void>();
  const list = (now?: number) => (
    <Chapters label="Какво има в записа" chapters={[HERB, SONG]} now={now} onChoose={chosen} />
  );
  const { container, rerender } = render(list());
  const marked = () =>
    [...container.querySelectorAll('[aria-current="true"]')].map((each) => each.textContent);

  expect(screen.getByRole('list', { name: 'Какво има в записа' }).children).toHaveLength(2);
  expect(marked()).toEqual([]);

  await userEvent.click(screen.getByRole('button', { name: 'Запей! Част 2, 2:05' }));
  expect(chosen.mock.calls).toEqual([[SONG]]);

  rerender(list(1));
  expect(marked()).toEqual(['Запей! Част 2, 2:05']);
  expect(await accessibilityProblems(container)).toEqual([]);
});
