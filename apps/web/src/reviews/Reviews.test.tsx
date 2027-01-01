// @vitest-environment jsdom
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { addresses, alert, answer, asked, press, startAfresh } from '../../tests/answers.ts';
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
