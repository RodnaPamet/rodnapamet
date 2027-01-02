// @vitest-environment jsdom
import type { StewardApplications } from '@rodnapamet/contracts';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, test } from 'vitest';
import * as page from '../../app/[locale]/ekip/paziteli/page.tsx';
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
import { Applications } from './Applications.tsx';

type Application = StewardApplications['applications'][number];

const BELITSA: Application = {
  id: '0197f1f0-0000-7000-8000-000000000001',
  place: { id: '12', name: 'Белица', kind: 'village', municipality: 'Трявна' },
  member: '0197f1f0-0000-7000-8000-0000000000aa',
  isYours: false,
  why: 'Там е къщата на дядо ми.\n\nПазя снимки от селото.',
  shownAs: 'Донка Примерова, учителка',
  sentAt: '2026-12-01T10:00:00.000Z',
  stewards: 0,
};
const TRYAVNA: Application = {
  ...BELITSA,
  id: '0197f1f0-0000-7000-8000-000000000002',
  place: { id: '11', name: 'Трявна', kind: 'town', municipality: null },
  isYours: true,
  shownAs: null,
  stewards: 2,
};
const LIST = '/api/v1/staff/steward-applications';
const list = (applications: Application[] = [BELITSA, TRYAVNA], next: string | null = null) => ({
  applications,
  next,
});

const enter = async (first = list()) => {
  answer(200, { roles: ['moderator'] });
  answer(200, first);
  const shown = show(<page.default />);
  await screen.findByRole('heading', { name: 'Чакат отговор' });
  return shown;
};
const applications = async () => screen.findAllByRole('listitem');
const decision = () => JSON.parse(answers.mock.calls.at(-1)?.[1]?.body as string) as unknown;
const REASON = 'Напиши ни повече за селото.';

beforeEach(startAfresh);

describe('the list', () => {
  test('is for our team', async () => {
    answer(200, { roles: ['steward'] });
    show(<page.default />);
    await screen.findByText(/^Тази страница е за екипа ни/u);
    expect(asked()).toEqual(['GET /api/v1/profile']);
  });

  test('shows who wants to look after which place, and why', async () => {
    const { container } = await enter();
    const [first, second] = await applications();
    expect(addresses().at(-1)).toBe(`${LIST}?`);
    const inFirst = within(first ?? expect.fail());
    expect(inFirst.getByRole('link', { name: 'Белица' }).getAttribute('href')).toBe('/selo/12');
    expect(inFirst.getByText('Изпратено на 1 декември 2026 г.')).toBeDefined();
    expect(inFirst.getByText('Мястото още няма пазител.')).toBeDefined();
    expect(inFirst.getByText('Там е къщата на дядо ми.')).toBeDefined();
    expect(inFirst.getByText('Пазя снимки от селото.')).toBeDefined();
    expect(inFirst.getByText('Име за страницата: Донка Примерова, учителка')).toBeDefined();
    expect(inFirst.getByRole('link', { name: 'Профилът на човека' }).getAttribute('href')).toBe(
      `/ekip#${BELITSA.member}`,
    );
    const inSecond = within(second ?? expect.fail());
    expect(inSecond.getByText('Пазители сега: 2')).toBeDefined();
    expect(inSecond.getByText('Не иска име на страницата.')).toBeDefined();
    expect(await accessibilityProblems(container)).toEqual([]);
  });

  test('tells the answers of two places apart', async () => {
    const { container } = await enter(list([BELITSA, { ...TRYAVNA, isYours: false }]));
    await applications();
    expect(screen.getByRole('form', { name: 'Приемане на пазителя на Белица' })).toBeDefined();
    expect(screen.getByRole('form', { name: 'Приемане на пазителя на Трявна' })).toBeDefined();
    expect(await accessibilityProblems(container)).toEqual([]);
  });

  test('leaves one’s own wish to others', async () => {
    await enter(list([TRYAVNA]));
    const [mine] = await applications();
    const inMine = within(mine ?? expect.fail());
    expect(inMine.getByText(/^Това желание е от теб/u)).toBeDefined();
    expect(inMine.queryByRole('button')).toBeNull();
    expect(inMine.queryByRole('link', { name: 'Профилът на човека' })).toBeNull();
  });

  test('may be empty', async () => {
    await enter(list([]));
    await screen.findByText('Няма желания, които чакат.');
  });

  test('goes on', async () => {
    await enter(list([BELITSA], BELITSA.id));
    await applications();
    answer(200, list([TRYAVNA]));
    press('Покажи още');
    await screen.findByRole('link', { name: 'Трявна' });
    expect(addresses().at(-1)).toBe(`${LIST}?&after=${BELITSA.id}`);
    expect(await applications()).toHaveLength(2);
  });

  test('is not in the page itself', () => {
    // The words are left out, because nothing may be made of them yet.
    const props = { profile: '/', home: '/', language: 'bg' } as ComponentProps<
      typeof Applications
    >;
    expect(renderToStaticMarkup(<Applications {...props} />)).toBe('');
  });
});

describe('an answer', () => {
  test('of yes stands in the place of the application', async () => {
    await enter();
    await applications();
    answer(200);
    press('Приеми');
    await focusWhen(() => screen.queryByText('Готово. Белица има нов пазител.'));
    expect(document.activeElement?.textContent).toBe('Готово. Белица има нов пазител.');
    expect(asked()).toEqual([`POST ${LIST}/${BELITSA.id}/decision`, { decision: 'accept' }]);
    expect(await applications()).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Приеми' })).toBeNull();
  });

  test('of no comes with a reason, without an ЕГН', async () => {
    await enter();
    await applications();
    unfold('Откажи');
    fill('Защо отказваме', 'Каза, че е 7523169263 и пита');
    press('Откажи');
    await screen.findByText('Напиши причината, без ЕГН.');
    expect(answers).toHaveBeenCalledTimes(2);
    fill('Защо отказваме', REASON);
    answer(200);
    press('Откажи');
    await screen.findByText(/^Отказахме за Белица\./u);
    expect(decision()).toEqual({ decision: 'decline', reason: REASON });
  });

  test('may have been given by somebody else', async () => {
    await enter();
    await applications();
    answer(409);
    press('Приеми');
    expect(await alert()).toMatch(/^Междувременно друг е отговорил/u);
  });

  test('needs a session', async () => {
    await enter();
    await applications();
    answer(401);
    answer(401);
    press('Приеми');
    await screen.findByRole('link', { name: 'Вход' });
  });
});
