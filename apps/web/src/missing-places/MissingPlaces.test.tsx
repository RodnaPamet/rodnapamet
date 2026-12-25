// @vitest-environment jsdom
import type { MissingPlaces as Listed } from '@rodnapamet/contracts';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { screen, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, test } from 'vitest';
import * as page from '../../app/[locale]/ekip/lipsvashti-mesta/page.tsx';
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
  unfold,
} from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import { MissingPlaces } from './MissingPlaces.tsx';

type Place = Listed['places'][number];

const TRYAVNA = { id: '11', name: 'Трявна', kind: 'town', municipality: null } as const;
const UPPER: Place = {
  id: '0197f1f0-0000-7000-8000-000000000001',
  name: 'Горна махала',
  kind: 'quarter',
  status: 'existing',
  near: TRYAVNA,
  sentAt: '2026-12-01T10:00:00.000Z',
  member: '0197f1f0-0000-7000-8000-0000000000aa',
  point: { latitude: 42.87, longitude: 25.5 },
  history: 'Там са живели дванадесет семейства.\n\nИмало е и училище.',
  source: 'Баба ми е родена там.',
  alike: [
    { id: '12', name: 'Горна', kind: 'village', municipality: 'Трявна', status: 'abandoned' },
  ],
};
const LOWER: Place = {
  ...UPPER,
  id: '0197f1f0-0000-7000-8000-000000000002',
  name: 'Долна махала',
  status: 'flooded',
  point: null,
  history: null,
  alike: [],
};
const LIST = '/api/v1/staff/missing-places';
const list = (places: Place[] = [UPPER, LOWER], next: string | null = null): Listed => ({
  places,
  next,
});

const enter = async (first = list()) => {
  answer(200, { roles: ['moderator'] });
  answer(200, first);
  const shown = show(<page.default />);
  await screen.findByRole('heading', { name: 'Чакат отговор' });
  return shown;
};
const link = (name: string) => screen.findByRole('link', { name });
/** The part of the page about one place: what surrounds its name. */
const about = async (name: string) => {
  const heading = await screen.findByText(name, { selector: 'b' });
  return within(heading.closest('li') ?? expect.fail());
};
const REASON = 'Това е улица, а не махала.';

beforeEach(startAfresh);

describe('the list', () => {
  test('is for our team', async () => {
    answer(200, { roles: ['steward'] });
    show(<page.default />);
    await screen.findByText(/^Тази страница е за екипа ни/u);
    expect(asked()).toEqual(['GET /api/v1/profile']);
  });

  test('shows what is missing where, how it is known, and what we already have', async () => {
    const { container } = await enter();
    const upper = await about('Горна махала');
    expect(addresses().at(-1)).toBe(`${LIST}?`);
    expect(upper.getByText('квартал, има го и днес')).toBeDefined();
    const address = (name: string) => upper.getByRole('link', { name }).getAttribute('href');
    expect(address('Трявна')).toBe('/grad/11');
    expect(address('На картата: 42.8700, 25.5000')).toBe(
      'https://www.openstreetmap.org/?mlat=42.87000&mlon=25.50000#map=15/42.87000/25.50000',
    );
    expect(address('Горна')).toBe('/selo/12');
    expect(address('Профилът на човека')).toBe(`/ekip#${UPPER.member}`);
    expect(upper.getByText('Изпратено на 1 декември 2026 г.')).toBeDefined();
    expect(upper.getByText('Там са живели дванадесет семейства.')).toBeDefined();
    expect(upper.getByText('Имало е и училище.')).toBeDefined();
    expect(upper.getByText('Откъде се знае: Баба ми е родена там.')).toBeDefined();
    expect(upper.getByText('Вече имаме места с подобно име:')).toBeDefined();
    expect(upper.getByText(/село, изоставено$/u)).toBeDefined();
    expect(await accessibilityProblems(container)).toEqual([]);
  });

  test('says what is not known', async () => {
    await enter(list([LOWER]));
    const lower = await about('Долна махала');
    expect(lower.getByText('квартал, под водата на язовир')).toBeDefined();
    expect(lower.getByText('Не знаем къде точно е.')).toBeDefined();
    expect(lower.queryByText('Вече имаме места с подобно име:')).toBeNull();
  });

  test('may be empty', async () => {
    await enter(list([]));
    await screen.findByText('Няма места, които чакат.');
  });

  test('goes on', async () => {
    await enter(list([UPPER], UPPER.id));
    await about('Горна махала');
    answer(200, list([LOWER]));
    press('Покажи още');
    await about('Долна махала');
    expect(addresses().at(-1)).toBe(`${LIST}?&after=${UPPER.id}`);
  });

  test('is not in the page itself', () => {
    const words = {} as never;
    const bare = (
      <MissingPlaces
        paths={words}
        pages={words}
        texts={words}
        kinds={words}
        missing={words}
        profile="/"
        home="/"
        language="bg"
      />
    );
    expect(renderToStaticMarkup(bare)).toBe('');
  });
});

describe('an answer', () => {
  test('of yes says when the page appears', async () => {
    await enter(list([UPPER]));
    await about('Горна махала');
    answer(200, { became: { ...TRYAVNA, id: '30000' } });
    press('Приеми');
    await focusWhen(() => screen.queryByText(/^Готово\. Горна махала е в списъка\./u));
    expect(document.activeElement?.textContent).toBe(
      'Готово. Горна махала е в списъка. Страницата се появява до половин час.',
    );
    expect(asked()).toEqual([`POST ${LIST}/${UPPER.id}/decision`, { decision: 'accept' }]);
    expect(screen.queryByRole('button', { name: 'Приеми' })).toBeNull();
  });

  test('of no comes with a reason, without an ЕГН', async () => {
    await enter(list([UPPER]));
    await about('Горна махала');
    unfold('Откажи');
    fill('Защо отказваме', 'Каза, че е 7523169263 и пита');
    press('Откажи');
    await screen.findByText('Напиши причината, без ЕГН.');
    expect(answers).toHaveBeenCalledTimes(2);
    fill('Защо отказваме', REASON);
    answer(200, { became: null });
    press('Откажи');
    await screen.findByText(/^Отказахме Горна махала\./u);
    expect(asked()).toEqual([
      `POST ${LIST}/${UPPER.id}/decision`,
      { decision: 'decline', reason: REASON },
    ]);
  });

  test('may have been given by somebody else', async () => {
    await enter(list([UPPER]));
    await about('Горна махала');
    answer(409);
    press('Приеми');
    expect(await alert()).toMatch(/^Междувременно друг е отговорил/u);
  });

  test('needs a session', async () => {
    await enter(list([UPPER]));
    await about('Горна махала');
    answer(401);
    answer(401);
    press('Приеми');
    await link('Вход');
  });
});
