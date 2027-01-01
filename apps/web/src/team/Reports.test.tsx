// @vitest-environment jsdom
import type { ListedReports, OpenedReport } from '@rodnapamet/contracts';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import * as page from '../../app/[locale]/ekip/signali/page.tsx';
import {
  addresses,
  alert,
  answer,
  answers,
  asked,
  fill,
  press,
  startAfresh,
} from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';

beforeEach(startAfresh);

type Listed = ListedReports['reports'][number];

const ID = '3f2a91bc-5b6d-4e8f-9a0b-1c2d3e4f5b05';
const OTHER_ID = '7c04d2e1-5b6d-4e8f-9a0b-1c2d3e4f5b06';
const ITEM = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a80';
const LIST = '/api/v1/staff/reports';
const LISTED: Listed = {
  ...{ id: ID, number: '3F2A-91BC', kind: 'mistake', outcome: null, isObjectedTo: false },
  ...{ sentAt: '2026-12-14T08:10:00.000Z', waitsSince: '2026-12-14T08:10:00.000Z' },
  item: { id: ITEM, kind: 'photo', title: 'Жътва край реката', isShown: true },
};
const OPENED: OpenedReport = {
  ...LISTED,
  ...{ explanation: 'Селото е друго.\n\nТова е Белица.', name: 'Вера', email: 'vera@example.org' },
  ...{ language: 'en', hidAt: null, answers: [], objection: null, needsAnother: false },
  outcomes: ['corrected', 'unfounded'],
};
const HIDDEN: OpenedReport = {
  ...{ ...OPENED, kind: 'alive', name: null, email: null, hidAt: '2026-12-15T08:10:00.000Z' },
  ...{ item: { ...OPENED.item, title: null, isShown: false }, outcomes: ['not_shown'] },
};
const OBJECTED: OpenedReport = {
  ...{ ...OPENED, outcome: 'unfounded', isObjectedTo: true },
  waitsSince: '2026-12-17T08:10:00.000Z',
  answers: [{ answeredAt: '2026-12-16T08:10:00.000Z', outcome: 'unfounded', text: 'Вярно е.' }],
  objection: { objectedAt: '2026-12-17T08:10:00.000Z', text: 'Не е вярно.' },
};
const SETTLED: OpenedReport = {
  ...{ ...OBJECTED, outcome: 'corrected', waitsSince: null, outcomes: [] },
  answers: [
    ...OBJECTED.answers,
    { answeredAt: '2026-12-18T08:10:00.000Z', outcome: 'corrected', text: 'Поправихме го.' },
  ],
};

async function enter(reports: readonly Listed[] = [LISTED], next: string | null = null) {
  answer(200, { roles: ['moderator'] });
  answer(200, { reports, next });
  show(<page.default />);
  await screen.findByRole('button', { name: 'Покажи тези с отговор' });
  await waitFor(() => {
    expect(screen.queryByText('Четем сигналите…')).toBeNull();
  });
}

async function open(report: OpenedReport) {
  await enter([report]);
  answer(200, report);
  press(`Отвори сигнал ${report.number}`);
  await screen.findByText(`Сигнал ${report.number}`);
}

/** What the page tells of a report, by the name of each fact. */
const told = () =>
  Object.fromEntries(
    screen
      .getAllByRole('definition')
      .map((value): [string, string] => [
        value.previousElementSibling?.textContent ?? '',
        value.textContent,
      ]),
  );
const reply = (outcome: string, words: string) => {
  fill('Какво е направено', outcome);
  fill('Защо', words);
  press('Изпрати отговора');
};

describe('the list of reports', () => {
  it('says what is reported about what, and since when it waits', async () => {
    await enter([LISTED, { ...OBJECTED, id: OTHER_ID, number: '7C04-D2E1', item: HIDDEN.item }]);
    expect(addresses()).toEqual(['/api/v1/profile', `${LIST}?`]);
    const [first, second] = screen.getAllByRole('listitem').map(({ textContent }) => textContent);
    expect(first).toContain('Жътва край реката');
    expect(first).toContain('3F2A-91BC: има грешка');
    expect(first).toContain('чака от 14 декември 2026 г.');
    expect(second).toContain('Без заглавие');
    expect(second).toContain('чака от 17 декември 2026 г., защото има възражение');
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('shows those with an answer when one asks for them', async () => {
    await enter([]);
    expect(screen.getByText('Никой не чака отговор.')).toBeTruthy();
    answer(200, { reports: [{ ...LISTED, waitsSince: null, outcome: 'corrected' }], next: null });
    press('Покажи тези с отговор');
    expect(await screen.findByText('Поправено е и се вижда')).toBeTruthy();
    expect(asked()).toEqual([`GET ${LIST}?answered=yes`]);
    answer(200, { reports: [], next: null });
    press('Покажи тези, които чакат');
    await screen.findByText('Никой не чака отговор.');
  });

  it('offers the one from our letter at once', async () => {
    location.hash = OTHER_ID;
    await enter([]);
    answer(200, { ...OPENED, id: OTHER_ID });
    press('Отвори сигнал 7C04-D2E1');
    await screen.findByText('Сигнал 3F2A-91BC');
    expect(asked()).toEqual([`POST ${LIST}/${OTHER_ID}/openings`]);
  });
});

describe('an opened report', () => {
  it('shows what was written, and leads to the page and to the review', async () => {
    await open(OPENED);
    expect(told()).toEqual({
      ...{ Страница: 'Жътва край реката', 'В архива': 'Вижда се', Получен: '14 декември 2026 г.' },
      ...{ 'Какво не е наред': 'има грешка', 'Какво пише': 'Селото е друго.Това е Белица.' },
      ...{ Име: 'Вера', Имейл: 'vera@example.org', Език: 'английски' },
    });
    const title = screen.getByRole('link', { name: 'Жътва край реката' });
    expect(title.getAttribute('href')).toBe(`/arhiv/${ITEM}`);
    const review = screen.getByRole('link', { name: 'Към прегледа' });
    expect(review.getAttribute('href')).toBe('/ekip/pregled');
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('about somebody who is alive says that the page is hidden, and leads to its review', async () => {
    await open(HIDDEN);
    expect(told()).toMatchObject({
      ...{ Страница: 'Без заглавие', Име: 'не е казано', Имейл: 'не е казано' },
      'В архива': 'Не се вижда. Сайтът я скри сам на 15 декември 2026 г.',
    });
    const review = screen.getByRole('link', { name: 'Към прегледа' });
    expect(review.getAttribute('href')).toBe(`/ekip/pregled#${ITEM}`);
    expect(screen.getAllByRole('option').map(({ textContent }) => textContent)).toEqual([
      'Избери едно',
      'Не се вижда в архива',
    ]);
  });

  it('that is answered for good shows everything that was said, and no form', async () => {
    await open({ ...SETTLED, item: { ...SETTLED.item, isShown: false } });
    expect(told()).toMatchObject({
      'В архива': 'Не се вижда',
      'Отговорихме на 16 декември 2026 г.': 'Всичко е наред и се виждаВярно е.',
      'Възражение от 17 декември 2026 г.': 'Не е вярно.',
      'Отговорихме отново на 18 декември 2026 г.': 'Поправено е и се виждаПоправихме го.',
    });
    expect(screen.queryByRole('form')).toBeNull();
    answer(200, { reports: [], next: null });
    press('Към всички сигнали');
    await screen.findByText('Никой не чака отговор.');
  });

  it('with an objection waits for somebody else than whoever answered first', async () => {
    await open({ ...OBJECTED, needsAnother: true });
    expect(screen.getByText(/^Първият отговор е твой\./u)).toBeTruthy();
    expect(screen.queryByRole('form')).toBeNull();
  });
});

describe('our answer', () => {
  it('says what is done and why, and then all of them are shown again', async () => {
    await open(OPENED);
    answer(200, {});
    answer(200, { reports: [], next: null });
    reply('corrected', 'Поправихме мястото.');
    await screen.findByText('Готово. Отговорът тръгна.');
    await screen.findByText('Никой не чака отговор.');
    const [to, sent] = answers.mock.calls.at(-2) ?? [];
    expect(to).toBe(`${LIST}/${ID}/answer`);
    expect(JSON.parse(sent?.body as string)).toEqual({
      ...{ outcome: 'corrected', answer: 'Поправихме мястото.' },
    });
  });

  it('is the last one after an objection', async () => {
    await open(OBJECTED);
    expect(screen.getByText(/Този отговор е последният\./u)).toBeTruthy();
  });

  it('with a personal number does not leave the browser', async () => {
    await open(OPENED);
    const before = addresses().length;
    reply('unfounded', 'Номерът ѝ е 7523169263.');
    expect(await screen.findByText('Напиши поне 10 знака. Без ЕГН, моля.')).toBeTruthy();
    expect(addresses()).toHaveLength(before);
  });

  it('is refused when the page has changed in the meantime', async () => {
    await open(OPENED);
    answer(409);
    reply('unfounded', 'Всичко е наред.');
    expect(await alert()).toContain('Отвори сигнала отново.');
  });
});
