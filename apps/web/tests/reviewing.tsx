import type { OpenedReview } from '@rodnapamet/contracts';
import { screen, waitFor } from '@testing-library/react';
import * as page from '../app/[locale]/ekip/pregled/page.tsx';
import { answer, press } from './answers.ts';
import { WAITING, type Waiting } from './reviewed.ts';
import { show } from './show.tsx';

/** The page for one of our team, with what waits. */
export async function enter(items: readonly Waiting[] = [WAITING], next: string | null = null) {
  // What opens after a press is loaded only then. The first time that can take longer than a test waits.
  await import('../src/reviews/opened.ts');
  answer(200, { roles: ['moderator'] });
  answer(200, { items, next });
  show(<page.default />);
  await screen.findByRole('heading', { name: 'Какво чака преглед' });
  await waitFor(() => {
    if (screen.queryByText('Четем списъка…')) throw new Error('The list has not come.');
  });
}

/** One of our team takes what waits and sees it, with the answers to what the page then asks for. */
export async function openReview(review: OpenedReview, ...pages: readonly object[]) {
  await enter([{ ...WAITING, title: review.facts.title }]);
  answer(200, { until: review.until });
  answer(200, review);
  for (const one of pages) answer(200, one);
  press(`Отвори „${review.facts.title ?? 'Без заглавие'}“`);
  await screen.findByText('Какво е разказано');
}
