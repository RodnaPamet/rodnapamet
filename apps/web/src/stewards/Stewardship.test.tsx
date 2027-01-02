// @vitest-environment jsdom
import type { OpenedPlacePage, OwnStewardships } from '@rodnapamet/contracts';
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { screen, waitFor, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import * as page from '../../app/[locale]/pazitel/page.tsx';
import {
  addresses,
  alert,
  answer,
  answers,
  asked,
  dialog,
  fill,
  focusWhen,
  press,
  startAfresh,
} from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import { Stewardship } from './Stewardship.tsx';

const BELITSA = { id: '12', name: 'Белица', kind: 'village', municipality: 'Трявна' } as const;
const TRYAVNA = { id: '11', name: 'Трявна', kind: 'town', municipality: null } as const;
const OPENED: OpenedPlacePage = {
  place: BELITSA,
  language: 'bg',
  version: 0,
  facts: { ours: null, names: [], history: null, point: null },
  canDecide: false,
};
const STEWARDSHIP: OwnStewardships['stewardships'][number] = {
  id: '0197f1f0-0000-7000-8000-000000000001',
  place: BELITSA,
  since: '2026-12-05T10:00:00.000Z',
  shownAs: 'Донка Примерова, учителка',
};
const WAITING: OwnStewardships['applications'][number] = {
  id: '0197f1f0-0000-7000-8000-000000000002',
  place: BELITSA,
  sentAt: '2026-12-01T10:00:00.000Z',
  state: 'waiting',
  decidedAt: null,
  reason: null,
};
const own = (of: Partial<OwnStewardships> = {}): OwnStewardships => ({
  mayApply: true,
  stewardships: [],
  applications: [],
  ...of,
});

/** Opens the page for somebody with these places. The last says what comes of the place in the address. */
const enter = async (of: OwnStewardships = own(), place = '', then?: () => void) => {
  location.hash = place;
  answer(200, of);
  then?.();
  const shown = show(<page.default />);
  await waitFor(() => {
    expect(screen.queryByText('Зареждаме страницата…')).toBeNull();
  });
  return shown;
};
const apply = async () => {
  const shown = await enter(own(), '12', () => answer(200, OPENED));
  await screen.findByRole('form', { name: 'Желание да съм пазител' });
  return shown;
};
const WHY = 'Защо искаш да се грижиш за това място';
const NAME = 'Име, което да се вижда на страницата';
const REASON = 'Там е къщата на дядо ми.\nПазя снимки от селото.';
const link = (name: string | RegExp) => screen.getByRole('link', { name }).getAttribute('href');

beforeAll(teachDialogs);
beforeEach(startAfresh);

describe('whoever opens the page', () => {
  test('chooses a place first', async () => {
    await enter();
    expect(link('Намери мястото')).toBe('/mesta');
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });

  test('chooses one also if the address holds no number of a place', async () => {
    await enter(own(), 'Login');
    expect(link('Намери мястото')).toBe('/mesta');
  });

  test('is told who may be a steward', async () => {
    await enter(own({ mayApply: false }), '12');
    expect(screen.getByText(/^Пазители стават хора с попълнен профил/u)).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();
    expect(addresses()).toEqual(['/api/v1/account/stewardships']);
  });

  test('is asked to sign in', async () => {
    location.hash = '12';
    answer(401);
    show(<page.default />);
    expect((await screen.findByRole('link', { name: 'Вход' })).getAttribute('href')).toBe(
      '/#Login',
    );
  });

  test('can ask again if we did not answer', async () => {
    location.hash = '';
    answer(500);
    show(<page.default />);
    expect(await alert()).toBe('Не успяхме да заредим страницата.');
    answer(200, own());
    press('Опитай пак');
    await screen.findByRole('link', { name: 'Намери мястото' });
  });

  test('gets nothing of it with the page itself', () => {
    // The words are left out, because nothing may be made of them yet.
    const props = { language: 'bg' } as ComponentProps<typeof Stewardship>;
    expect(renderToStaticMarkup(<Stewardship {...props} />)).toBe('');
  });
});

describe('a wish to look after a place', () => {
  test('is sent with a name for the page', async () => {
    const { container } = await apply();
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(
      'Искам да съм пазител на Белица',
    );
    expect(await accessibilityProblems(container)).toEqual([]);
    fill(WHY, ` ${REASON} `);
    fill(NAME, ' Донка Примерова, учителка ');
    answer(200);
    answer(200, own({ applications: [WAITING] }));
    press('Изпрати');
    await focusWhen(() => screen.queryByText(/^Благодарим!/u));
    expect(document.activeElement?.textContent).toMatch(/^Благодарим!/u);
    const [to, wish] = answers.mock.calls[2] ?? [];
    expect(to).toBe('/api/v1/settlements/12/steward-applications');
    expect(JSON.parse(wish?.body as string)).toEqual({
      why: REASON,
      shownAs: 'Донка Примерова, учителка',
    });
    expect(screen.queryByRole('form')).toBeNull();
    await screen.findByText('Чака отговор');
  });

  test('needs no name for the page', async () => {
    await apply();
    fill(WHY, REASON);
    answer(200);
    answer(200, own({ applications: [WAITING] }));
    press('Изпрати');
    await screen.findByText('Чака отговор');
    expect(JSON.parse(answers.mock.calls[2]?.[1]?.body as string)).toEqual({
      why: REASON,
      shownAs: null,
    });
  });

  test('takes no ЕГН', async () => {
    await apply();
    fill(WHY, 'Аз съм 7523169263 и искам да помагам');
    fill(NAME, '7523169263');
    press('Изпрати');
    await screen.findByText('Напиши поне 20 знака, без ЕГН.');
    expect(screen.getByText(/^Напиши поне 2 знака, без ЕГН/u)).toBeDefined();
    expect(answers).toHaveBeenCalledTimes(2);
  });

  test('may be there already', async () => {
    await apply();
    fill(WHY, REASON);
    answer(409);
    press('Изпрати');
    expect(await alert()).toMatch(/^Вече си пазител на това място/u);
  });

  test('ends with the session', async () => {
    await apply();
    fill(WHY, REASON);
    answer(401);
    press('Изпрати');
    await screen.findByRole('link', { name: 'Вход' });
  });

  test('can not be about a place without a page', async () => {
    await enter(own(), '99999', () => answer(404));
    expect(await alert()).toBe('Не успяхме да заредим страницата.');
    answer(200, OPENED);
    press('Опитай пак');
    await screen.findByRole('form');
    expect(addresses().at(-1)).toBe('/api/v1/settlements/99999/content');
  });

  test('is not asked for while an answer is awaited, nor from its steward', async () => {
    const { unmount } = await enter(own({ applications: [WAITING] }), '12');
    expect(screen.queryByRole('form')).toBeNull();
    unmount();
    await enter(own({ stewardships: [STEWARDSHIP] }), '12');
    expect(screen.queryByRole('form')).toBeNull();
    expect(answers).toHaveBeenCalledTimes(2);
  });

  test('can come again after a no', async () => {
    const declined = {
      ...WAITING,
      state: 'declined',
      decidedAt: '2026-12-03T10:00:00.000Z',
      reason: 'Напиши ни повече за селото.',
    } as const;
    await enter(own({ applications: [declined] }), '12', () => answer(200, OPENED));
    await screen.findByRole('form');
    expect(screen.getByText('Отказано на 3 декември 2026 г.')).toBeDefined();
    expect(screen.getByText('Изпратено на 1 декември 2026 г.')).toBeDefined();
    expect(screen.getByText('Отговорът ни: Напиши ни повече за селото.')).toBeDefined();
  });
});

describe('the places that somebody looks after', () => {
  const both = own({
    stewardships: [STEWARDSHIP, { ...STEWARDSHIP, id: 'other', place: TRYAVNA, shownAs: null }],
  });

  test('lead to their pages and to the corrections there', async () => {
    const { container } = await enter(both);
    expect(link('Белица')).toBe('/selo/12');
    expect(link('Трявна')).toBe('/grad/11');
    const [first, second] = screen.getAllByRole('listitem');
    expect(first?.textContent).toContain('(Трявна)');
    expect(first?.textContent).toContain('От 5 декември 2026 г.');
    expect(first?.textContent).toContain('На страницата пише: Донка Примерова, учителка');
    expect(second?.textContent).toContain('На страницата няма име.');
    const corrections = within(first ?? expect.fail()).getByRole('link', { name: /^Поправките/u });
    expect(corrections.getAttribute('href')).toBe('/popravki#12');
    expect(screen.getAllByRole('button', { name: /^Махни името ми/u })).toHaveLength(1);
    expect(await accessibilityProblems(container)).toEqual([]);
  });

  test('can show no name any more', async () => {
    await enter(own({ stewardships: [STEWARDSHIP] }));
    press('Махни името ми: Белица');
    answer(200);
    answer(200, own({ stewardships: [{ ...STEWARDSHIP, shownAs: null }] }));
    press('Махни името ми', dialog());
    await focusWhen(() => screen.queryByText(/^Готово\. До около час/u));
    expect(document.activeElement?.textContent).toMatch(/^Готово\. До около час/u);
    expect(answers.mock.calls[1]?.[0]).toBe(`/api/v1/account/stewardships/${STEWARDSHIP.id}/name`);
    await screen.findByText('На страницата няма име.');
  });

  test('can be left, and one hears of every change', async () => {
    await enter(both);
    press('Не искам да съм пазител: Белица');
    answer(200);
    answer(200, own({ stewardships: both.stewardships.slice(1) }));
    press('Не искам да съм пазител', dialog());
    await screen.findByText(/^Готово\. Вече не си пазител на Белица\./u);
    expect(answers.mock.calls[1]?.[0]).toBe(`/api/v1/account/stewardships/${STEWARDSHIP.id}`);
    await waitFor(() => {
      expect(screen.getAllByRole('listitem')).toHaveLength(1);
    });
    press('Не искам да съм пазител: Трявна');
    answer(200);
    answer(200, own());
    press('Не искам да съм пазител', dialog());
    await focusWhen(() => screen.queryByText(/Вече не си пазител на Трявна\./u));
    expect(document.activeElement?.textContent).toMatch(/Вече не си пазител на Трявна\./u);
  });

  test('stay if one thinks again', async () => {
    await enter(both);
    press('Не искам да съм пазител: Белица');
    press('Затвори', dialog());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(asked()).toEqual(['GET /api/v1/account/stewardships']);
  });

  test('are looked up again if one was taken in the meantime', async () => {
    await enter(own({ stewardships: [STEWARDSHIP] }));
    press('Не искам да съм пазител: Белица');
    answer(404);
    answer(200, own());
    press('Не искам да съм пазител', dialog());
    await screen.findByRole('link', { name: 'Намери мястото' });
    await waitFor(() => {
      expect(screen.queryByRole('listitem')).toBeNull();
    });
  });
});
