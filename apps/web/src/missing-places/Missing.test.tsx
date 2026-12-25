// @vitest-environment jsdom
import type { FoundPlaces, OwnMissingPlaces } from '@rodnapamet/contracts';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as page from '../../app/[locale]/lipsva-myasto/page.tsx';
import {
  addresses,
  alert,
  answer,
  answers,
  asked,
  fill,
  focusWhen,
  press,
  startAfresh,
} from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import type { Locale } from '../i18n/routing.ts';
import { Missing } from './Missing.tsx';

const TRYAVNA = { id: '11', name: 'Трявна', kind: 'town', municipality: null } as const;
const WAITING: OwnMissingPlaces['places'][number] = {
  id: '0197f1f0-0000-7000-8000-000000000001',
  name: 'Горна махала',
  kind: 'quarter',
  status: 'existing',
  near: TRYAVNA,
  sentAt: '2026-12-01T10:00:00.000Z',
  state: 'waiting',
  decidedAt: null,
  reason: null,
  became: null,
};
const DECIDED = { ...WAITING, decidedAt: '2026-12-05T10:00:00.000Z' };
const FOUND: FoundPlaces = {
  places: [
    {
      ...{ id: '11', name: 'Трявна', nameLatin: 'Tryavna', kind: 'town', status: 'existing' },
      municipality: { name: 'Трявна', nameLatin: 'Tryavna' },
      region: { name: 'Габрово', nameLatin: 'Gabrovo' },
      country: 'BG',
      foundBy: null,
    },
  ],
  hasMore: false,
};

/** Opens the page for somebody who has already told us of these places. */
const enter = async (places: OwnMissingPlaces['places'] = [], locale: Locale = 'bg') => {
  answer(200, { places });
  const shown = show(<page.default />, locale);
  await screen.findByRole('form');
  return shown;
};
const choose = (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const near = () => screen.getByRole('combobox', { name: 'Кое село или град е най-близо?' });
const pickNear = async () => {
  answer(200, FOUND);
  fireEvent.change(near(), { target: { value: 'трявна' } });
  await screen.findByRole('option', { name: /^Трявна/u });
  fireEvent.keyDown(near(), { key: 'Enter' });
};
/** Fills in what nobody may leave empty. */
const fillIn = async () => {
  fill('Как се казва?', ' Горна махала ');
  choose('Какво е?', 'quarter');
  choose('Има ли го днес?', 'existing');
  await pickNear();
  fill(POINT, '42.87, 25.5');
  fill('Откъде го знаеш?', ' Баба ми е родена там. ');
};
const POINT = 'Къде е? Две числа: ширина и дължина';
const STORY = 'Там са живели дванадесет семейства.';
const WISH = {
  name: 'Горна махала',
  kind: 'quarter',
  status: 'existing',
  near: '11',
  point: { latitude: 42.87, longitude: 25.5 },
  history: null,
  source: 'Баба ми е родена там.',
};

beforeEach(startAfresh);

describe('whoever opens the page', () => {
  test('is asked to sign in', async () => {
    answer(401);
    show(<page.default />);
    expect((await screen.findByRole('link', { name: 'Вход' })).getAttribute('href')).toBe(
      '/#Login',
    );
    expect(screen.queryByRole('form')).toBeNull();
  });

  test('can ask again if we did not answer', async () => {
    answer(500);
    show(<page.default />);
    expect(await alert()).toBe('Не успяхме да заредим страницата.');
    answer(200, { places: [] });
    press('Опитай пак');
    await screen.findByRole('form');
  });

  test('finds a form without mistakes, and no list as long as there is nothing in it', async () => {
    const { container } = await enter();
    expect(addresses()).toEqual(['/api/v1/account/missing-places']);
    expect(screen.queryByRole('heading', { name: 'Места, за които ни каза' })).toBeNull();
    const kinds = within(screen.getByLabelText('Какво е?')).getAllByRole('option');
    expect(kinds.map(({ textContent }) => textContent)).toEqual([
      ...['Избери', 'Квартал', 'Махала', 'Колиби', 'Село', 'Манастир', 'Курорт', 'Град'],
    ]);
    expect(await accessibilityProblems(container)).toEqual([]);
  });

  test('reads it in English too', async () => {
    await enter([WAITING], 'en');
    expect(screen.getByRole('heading', { name: 'Places you told us of' })).toBeDefined();
    expect(screen.getByText('Waiting for an answer')).toBeDefined();
  });

  test('gets nothing of it with the page itself', () => {
    const words = {} as never;
    const bare = (
      <Missing
        paths={words}
        pages={words}
        texts={words}
        words={words}
        missing={words}
        locale="bg"
      />
    );
    expect(renderToStaticMarkup(bare)).toBe('');
  });
});

describe('telling of a place', () => {
  test('thanks, empties the form and shows the place in the list', async () => {
    await enter();
    await fillIn();
    answer(200, {});
    answer(200, { places: [WAITING] });
    press('Изпрати');
    await focusWhen(() => screen.queryByText(/^Благодарим!/u));
    expect(document.activeElement?.textContent).toMatch(/^Благодарим!/u);
    const [to, sent] = answers.mock.calls[2] ?? [];
    expect(to).toBe('/api/v1/missing-places');
    expect(JSON.parse(sent?.body as string)).toEqual(WISH);
    await screen.findByText('Чака отговор');
    expect(screen.getByLabelText<HTMLInputElement>('Как се казва?').value).toBe('');
    expect(near()).toHaveProperty('value', '');
  });

  test('may do without the point if the place is gone, and may tell its story', async () => {
    await enter();
    await fillIn();
    choose('Има ли го днес?', 'flooded');
    fill(POINT, '');
    fill('Какво знаеш за него?', STORY);
    answer(200, {});
    answer(200, { places: [] });
    press('Изпрати');
    await screen.findByText(/^Благодарим!/u);
    const sent = JSON.parse(answers.mock.calls[2]?.[1]?.body as string) as unknown;
    expect(sent).toEqual({ ...WISH, status: 'flooded', point: null, history: STORY });
  });

  test.each([
    ['Как се казва?', 'Gorna mahala', 'Напиши името на кирилица, с главна буква и без цифри.'],
    [POINT, 'до реката', /^Напиши две числа/u],
    [POINT, '', /^Напиши две числа/u],
    ['Какво знаеш за него?', 'Стара махала.', /^Напиши поне 20 знака/u],
    ['Какво знаеш за него?', 'Там живее човек с ЕГН 7523169263.', /^Напиши поне 20 знака/u],
    ['Откъде го знаеш?', 'Да.', /^Напиши откъде го знаеш/u],
    ['Откъде го знаеш?', 'От човека с ЕГН 7523169263.', /^Напиши откъде го знаеш/u],
  ])('finds a mistake in "%s" before anything is sent: %s', async (label, written, says) => {
    await enter();
    await fillIn();
    fill(label, written);
    press('Изпрати');
    expect(await screen.findByText(says)).toBeDefined();
    expect(document.activeElement).toBe(screen.getByLabelText(label));
    expect(answers).toHaveBeenCalledTimes(2);
  });

  test('needs a nearest place out of the list, also after its name was changed', async () => {
    await enter();
    await fillIn();
    fireEvent.change(near(), { target: { value: 'т' } });
    press('Изпрати');
    await screen.findByText('Напиши името и избери мястото от списъка под него.');
    expect(document.activeElement).toBe(near());
    expect(near().getAttribute('aria-invalid')).toBe('true');
    expect(answers).toHaveBeenCalledTimes(2);
  });

  test('shows what only the server can know: that the point lies too far away', async () => {
    await enter();
    await fillIn();
    answer(400, { error: { code: 'bad_request', fields: ['body.point'] } });
    press('Изпрати');
    await screen.findByText(/^Напиши две числа.*до 50 километра/u);
  });

  test('has an end while many others wait', async () => {
    await enter();
    await fillIn();
    answer(429);
    press('Изпрати');
    await vi.waitFor(() => {
      expect(screen.getByText(/^Още не сме отговорили за другите места/u)).toBeDefined();
    });
  });

  test('needs a session', async () => {
    await enter();
    await fillIn();
    answer(401);
    press('Изпрати');
    await screen.findByRole('link', { name: 'Вход' });
  });
});

describe('what somebody told us of before', () => {
  test('stands there with our answer, and leads to the page once there is one', async () => {
    const { container } = await enter([
      WAITING,
      {
        ...DECIDED,
        id: '0197f1f0-0000-7000-8000-000000000002',
        name: 'Долна махала',
        state: 'accepted',
        became: { id: '30000', name: 'Долна махала', kind: 'quarter', municipality: 'Трявна' },
      },
      {
        ...DECIDED,
        id: '0197f1f0-0000-7000-8000-000000000003',
        name: 'Средна махала',
        state: 'declined',
        reason: 'Това е улица.',
      },
    ]);
    await screen.findByRole('heading', { name: 'Места, за които ни каза' });
    const [first, second, third] = screen.getAllByRole('listitem').map((item) => within(item));
    expect(first?.getByText('Чака отговор')).toBeDefined();
    expect(first?.getByText('Изпратено на 1 декември 2026 г.')).toBeDefined();
    expect(first?.getByText('Близо до Трявна')).toBeDefined();
    expect(first?.queryByRole('link', { name: 'Горна махала' })).toBeNull();
    expect(second?.getByText('Прието на 5 декември 2026 г.')).toBeDefined();
    const link = second?.getByRole('link', { name: 'Долна махала' });
    expect(link?.getAttribute('href')).toBe('/selo/30000');
    expect(third?.getByText('Отказано на 5 декември 2026 г.')).toBeDefined();
    expect(third?.getByText('Отговорът ни: Това е улица.')).toBeDefined();
    expect(await accessibilityProblems(container)).toEqual([]);
    expect(asked()).toEqual(['GET /api/v1/account/missing-places']);
    await waitFor(() => {
      expect(screen.queryByText('Зареждаме страницата…')).toBeNull();
    });
  });
});
