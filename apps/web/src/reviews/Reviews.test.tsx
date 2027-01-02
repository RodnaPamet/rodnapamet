// @vitest-environment jsdom
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sealItem, takeDownItem } from '@rodnapamet/contracts';
import {
  addresses,
  alert,
  answer,
  asked,
  fill,
  press,
  startAfresh,
  unfold,
} from '../../tests/answers.ts';
import { ID, LIST, OTHER, OTHER_ID, PHOTO, WAITING } from '../../tests/reviewed.ts';
import { enter, openReview } from '../../tests/reviewing.tsx';

beforeAll(teachDialogs);
beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-22T09:00:00+02:00'), toFake: ['Date'] });
  startAfresh();
});
afterEach(() => {
  vi.useRealTimers();
});

const TAKEDOWNS = takeDownItem.path;
const until = '2026-12-23T07:00:00.000Z';

describe('the list of what waits for a review', () => {
  it('says what each thing is, and why one of us looks at it', async () => {
    await enter([WAITING, { ...OTHER, notBefore: '2027-01-04T10:00:00.000Z' }]);
    expect(screen.getByText('Жътва край реката')).toBeTruthy();
    expect(screen.getByText('Снимка, Белица (Трявна)')).toBeTruthy();
    expect(screen.getAllByText(/^Чака от 14 декември 2026/u)).toHaveLength(2);
    expect(screen.getAllByText(/още няма пет публикувани неща/u)).toHaveLength(2);
    expect(screen.getByText('Без заглавие')).toBeTruthy();
    expect(screen.getByText('Запис')).toBeTruthy();
    expect(screen.getByText(/^Може да излезе най-рано на 4 януари 2027/u)).toBeTruthy();
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('opens nothing that somebody else is looking at', async () => {
    await enter([
      { ...WAITING, taken: { until, isYours: false } },
      { ...OTHER, taken: { until, isYours: true } },
    ]);
    expect(screen.getByText(/^Друг от екипа го преглежда, до 23 декември/u)).toBeTruthy();
    expect(screen.getByText(/^Взето от теб до 23 декември/u)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Отвори/u })).toBeNull();
    answer(200, { until });
    answer(200, PHOTO);
    press('Продължи с „Без заглавие“');
    await screen.findByText('Какво е разказано');
    expect(addresses().slice(-2)).toEqual([`${LIST}/${OTHER_ID}/taking`, `${LIST}/${OTHER_ID}`]);
  });

  it('shows more of it, and says when there is nothing', async () => {
    await enter([WAITING], ID);
    answer(200, { items: [OTHER], next: null });
    press('Покажи още');
    expect(await screen.findByText('Без заглавие')).toBeTruthy();
    expect(asked()).toEqual([`GET ${LIST}?&after=${ID}`]);
  });

  it('says so when nothing waits', async () => {
    await enter([]);
    expect(screen.getByText('Нищо не чака преглед.')).toBeTruthy();
  });

  it.each([
    [409, /друг от екипа го е взел междувременно/u],
    [404, /вече го няма/u],
    [429, /много опити наведнъж/u],
    [500, /^Не успяхме/u],
  ])('stays at the list when the server answers %i', async (status, words) => {
    await enter();
    answer(status);
    press('Отвори „Жътва край реката“');
    expect(await alert()).toMatch(words);
    expect(screen.getByText('Жътва край реката')).toBeTruthy();
  });

  it('asks somebody who is no longer signed in to do so', async () => {
    await enter();
    answer(401);
    answer(401);
    press('Отвори „Жътва край реката“');
    expect(await screen.findByRole('link', { name: 'Вход' })).toBeTruthy();
  });
});

describe('something that one of us has taken', () => {
  it('can be kept for longer', async () => {
    await openReview(PHOTO);
    expect(screen.getByText(/^Взето от теб до 23 декември/u)).toBeTruthy();
    answer(200, { until: '2026-12-24T08:00:00.000Z' });
    press('Задръж го още 24 часа');
    expect(await screen.findByText('Задържано е.')).toBeTruthy();
    expect(asked()).toEqual([`POST ${LIST}/${ID}/taking`]);
    expect(screen.getByText(/^Взето от теб до 24 декември/u)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Задръж го още 24 часа' })).toBeTruthy();
  });

  it('can be left to somebody else', async () => {
    await openReview(PHOTO);
    answer(200);
    answer(200, { items: [WAITING], next: null });
    press('Остави го на друг от екипа');
    expect(await screen.findByText('Оставено е. Сега може да го вземе друг.')).toBeTruthy();
    expect(addresses().slice(-2)).toEqual([`${LIST}/${ID}/taking`, `${LIST}?`]);
    expect(await screen.findByText('Жътва край реката')).toBeTruthy();
  });

  it('stays taken when one of us goes back to the list', async () => {
    await openReview(PHOTO);
    answer(200, { items: [{ ...WAITING, taken: { until, isYours: true } }], next: null });
    press('Към целия списък');
    expect(await screen.findByRole('button', { name: /^Продължи с/u })).toBeTruthy();
    expect(addresses().at(-1)).toBe(`${LIST}?`);
    await waitFor(() => {
      expect(document.activeElement?.contains(screen.getByText('Жътва край реката'))).toBe(true);
    });
  });

  it('is asked for again when it has not come', async () => {
    await enter();
    answer(200, { until });
    answer(409);
    press('Отвори „Жътва край реката“');
    expect(await screen.findByText(/Може би времето за прегледа е изтекло/u)).toBeTruthy();
    answer(200, PHOTO);
    press('Опитай пак');
    expect(await screen.findByText('Какво е разказано')).toBeTruthy();
  });
});

const REPORTED = {
  ...{ ...OTHER, title: 'Седянка', hiddenAt: '2026-12-20T10:00:00.000Z' },
  reasons: ['watched' as const],
};
const WHY = 'Вижда се детето на съседите, а те не са съгласни.';
const ADDRESS = `https://rodnapamet.bg/arhiv/${OTHER_ID.toUpperCase()}#2`;

describe('what nobody can see any more', () => {
  it('has a list of its own, to which one of us comes back', async () => {
    await enter();
    answer(200, { items: [REPORTED], next: null });
    press('Виж свалените неща');
    expect(await screen.findByText('Седянка')).toBeTruthy();
    expect(asked()).toEqual([`GET ${LIST}?which=hidden`]);
    expect(screen.getByRole('heading', { name: 'Свалени неща' })).toBeTruthy();
    expect(screen.getByText(/^Не се вижда от 20 декември 2026/u)).toBeTruthy();
    expect(screen.queryByText('Жътва край реката')).toBeNull();
    expect(await accessibilityProblems(document.body)).toEqual([]);

    answer(200, { until });
    answer(200, { ...PHOTO, hiddenAt: REPORTED.hiddenAt });
    press('Отвори „Седянка“');
    await screen.findByText('Какво е разказано');
    answer(200, { items: [], next: null });
    press('Към целия списък');
    expect(await screen.findByText('Нищо не е свалено.')).toBeTruthy();
    expect(addresses().at(-1)).toBe(`${LIST}?which=hidden`);

    answer(200, { items: [WAITING], next: null });
    press('Виж новите неща');
    expect(await screen.findByText('Жътва край реката')).toBeTruthy();
    expect(addresses().at(-1)).toBe(`${LIST}?`);
  });
});

describe('something on the site that is wrong', () => {
  /** One of our team opens the form below the list. */
  async function begin() {
    await enter();
    unfold('Свали нещо от сайта');
    await screen.findByLabelText('Адрес на страницата');
  }

  it('is taken down by the address of its page, with the reasons', async () => {
    await begin();
    fill('Адрес на страницата', ADDRESS);
    fill('Основание', 'rules');
    fill('Как разбрахме', 'team');
    fill('Какво не е наред', ` ${WHY} `);
    answer(200);
    answer(200, { items: [WAITING], next: null });
    press('Свали го');
    expect(await screen.findByText(/^Свалено е\. Писахме на човека защо\./u)).toBeTruthy();
    const [to, about] = vi.mocked(fetch).mock.calls.at(-2) ?? [];
    expect([about?.method, to]).toEqual(['POST', TAKEDOWNS]);
    expect(JSON.parse(about?.body as string)).toEqual({
      ...{ item: OTHER_ID, ground: 'rules', cause: 'team', explanation: WHY },
    });
    expect(addresses().at(-1)).toBe(`${LIST}?`);
  });

  it('stays where it is without an address and a whole explanation', async () => {
    await begin();
    fill('Адрес на страницата', 'https://rodnapamet.bg/mesta');
    fill('Какво не е наред', 'Не е вярно.');
    press('Свали го');
    await screen.findByText(/^Тук няма адрес на нещо от архива\./u);
    const isWrong = (label: string) => screen.getByLabelText(label).getAttribute('aria-invalid');
    expect([isWrong('Адрес на страницата'), isWrong('Какво не е наред')]).toEqual(['true', 'true']);

    fill('Адрес на страницата', ADDRESS);
    fill('Какво не е наред', 'Пише ЕГН-то на Донка: 7523169263.');
    press('Свали го');
    expect(await screen.findByText(/^Провери обяснението\./u)).toBeTruthy();
    expect(screen.queryByText(/^Тук няма адрес/u)).toBeNull();
    expect(addresses().filter((address) => address === TAKEDOWNS)).toEqual([]);
  });

  it('may be gone already, or nowhere', async () => {
    await begin();
    fill('Адрес на страницата', OTHER_ID);
    fill('Какво не е наред', WHY);
    answer(409);
    press('Свали го');
    expect(await alert()).toMatch(/^Това не е в архива\./u);
    answer(400, { error: { code: 'bad_request', fields: ['body.item'] } });
    press('Свали го');
    expect(await screen.findByText(/^Тук няма адрес на нещо от архива\./u)).toBeTruthy();
  });
});

describe('something that may be evidence of a crime', () => {
  const SAW = 'На снимката някой бие дете.';
  const SEALS = sealItem.path;

  /** One of our team opens the form below the list. */
  async function begin() {
    await enter();
    unfold('Запечатай нещо за полицията');
    await screen.findByLabelText('Какво видя');
  }
  const agree = () => {
    fireEvent.click(screen.getByLabelText('Разбирам, че никой от нас няма да го види повече.'));
  };

  it('is sealed by the address of its page, and nobody sees it again', async () => {
    await begin();
    fill('Адрес на страницата', ADDRESS);
    fill('Какво видя', SAW);
    agree();
    answer(200);
    answer(200, { items: [], next: null });
    press('Запечатай го');
    expect(await screen.findByText(/^Запечатано е\./u)).toBeTruthy();
    const [to, about] = vi.mocked(fetch).mock.calls.at(-2) ?? [];
    expect([about?.method, to]).toEqual(['POST', SEALS]);
    expect(JSON.parse(about?.body as string)).toEqual({
      ...{ item: OTHER_ID, explanation: SAW, isSure: true },
    });
  });

  it('is not sealed without an address, or with a personal number', async () => {
    await begin();
    const before = addresses().length;
    fill('Адрес на страницата', 'https://www.rodnapamet.bg/arhiv');
    fill('Какво видя', 'Детето е с номер 7523169263, на снимката.');
    agree();
    press('Запечатай го');
    expect(await screen.findByText(/^Тук няма адрес на нещо от архива\./u)).toBeTruthy();
    expect(screen.getByText('Провери обяснението. Без ЕГН, моля.')).toBeTruthy();
    expect(addresses()).toHaveLength(before);
  });

  it('may be gone already', async () => {
    await begin();
    fill('Адрес на страницата', ADDRESS);
    fill('Какво видя', SAW);
    agree();
    answer(404);
    press('Запечатай го');
    expect(await alert()).toContain('Това вече го няма.');
  });
});
