// @vitest-environment jsdom
import type { FoundMember, ListedRequests, OpenedRequest } from '@rodnapamet/contracts';
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as page from '../../app/[locale]/ekip/iskaniya/page.tsx';
import {
  addresses,
  alert,
  answer,
  asked,
  dialog,
  fill,
  press,
  startAfresh,
  unfold,
} from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';

beforeAll(teachDialogs);
beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-22T09:00:00+02:00'), toFake: ['Date'] });
  startAfresh();
});
afterEach(() => {
  vi.useRealTimers();
});

type Listed = ListedRequests['requests'][number];

const [ID, OTHER_ID] = [
  '3f2a91bc-5b6d-4e8f-9a0b-1c2d3e4f5b05',
  '7c04d2e1-5b6d-4e8f-9a0b-1c2d3e4f5b06',
];
const STOYAN = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b';
const LIST = '/api/v1/staff/data-requests';
const LISTED: Listed = {
  id: ID,
  number: '3F2A-91BC',
  askedAt: '2026-12-14T08:10:00.000Z',
  language: 'bg',
  subject: 'self',
  wish: 'copy',
  answerBy: '2027-01-14',
  isExtended: false,
  closedAt: null,
  outcome: null,
};
const OTHER: Listed = { ...LISTED, id: OTHER_ID, number: '7C04-D2E1' };
const OPENED: OpenedRequest = {
  ...LISTED,
  name: 'Вера',
  email: 'vera@example.com',
  personName: null,
  details: 'Искам да видя всичко.\nБлагодаря!',
  canExtend: true,
  extendedBecause: null,
  answer: null,
  deceased: [],
  others: [],
};
const FAMILY: OpenedRequest = { ...OPENED, subject: 'deceased', personName: 'Стоян Примеров' };
const REPORTED = { member: STOYAN, leavesAt: '2027-01-04T10:00:00.000Z', canCopy: false };
const FOUND: FoundMember = {
  id: STOYAN,
  since: '2026-03-01T10:00:00.000Z',
  roles: [],
  leavesAt: null,
  isSuspended: false,
  isYou: false,
  space: { used: 0, gigabytes: 20, until: null },
};

/** The page for an administrator, with what waits. */
async function enter(requests: readonly Listed[] = [LISTED], next: string | null = null) {
  answer(200, { roles: ['admin'] });
  answer(200, { requests, next });
  show(<page.default />);
  await screen.findByRole('button', { name: 'Покажи тези с отговор' });
  await waitFor(() => {
    expect(screen.queryByText('Четем исканията…')).toBeNull();
  });
}

async function open(request: OpenedRequest) {
  await enter([request]);
  answer(200, request);
  press(`Отвори искане ${request.number}`);
  await screen.findByText(`Искане ${request.number}`);
}

const NOBODY = 'Никой не чака отговор.';
/** After an answer all requests are shown again, and what happened is said below them. */
async function expectAll(words: string) {
  answer(200, { requests: [], next: null });
  await screen.findByText(words);
  await screen.findByText(NOBODY);
}

describe('the list of requests about data', () => {
  it('says who waits for what, and until when', async () => {
    const late: Listed = {
      ...OTHER,
      subject: 'deceased',
      answerBy: '2026-12-20',
      isExtended: true,
    };
    await enter([LISTED, late]);
    expect(screen.getByText('Да види данните, за себе си')).toBeDefined();
    expect(screen.getByText('отговор най-късно на 14 януари 2027 г.')).toBeDefined();
    const isLate = 'срокът изтече на 20 декември 2026 г., срокът е удължен';
    expect(screen.getByText(isLate)).toBeDefined();
    expect(addresses()[1]).toBe(`${LIST}?`);
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('shows those with an answer when somebody asks for them', async () => {
    await enter([]);
    expect(screen.getByText(NOBODY)).toBeDefined();
    const closedAt = '2026-12-20T10:00:00.000Z';
    answer(200, { requests: [{ ...LISTED, closedAt, outcome: 'refused' }], next: null });
    press('Покажи тези с отговор');
    await screen.findByText('отказано на 20 декември 2026 г.');
    expect(asked()).toEqual([`GET ${LIST}?answered=yes`]);

    answer(200, { requests: [], next: null });
    press('Покажи тези, които чакат');
    await screen.findByText(NOBODY);
    expect(asked()).toEqual([`GET ${LIST}?`]);
  });

  it('goes on where it ended, also when that fails at first', async () => {
    await enter([LISTED], ID);
    answer(500);
    press('Покажи още');
    expect(await alert()).toBe('Не успяхме да прочетем исканията.');
    answer(200, { requests: [OTHER], next: null });
    press('Опитай пак');
    await screen.findByText('7C04-D2E1');
    expect(screen.getByText('3F2A-91BC')).toBeDefined();
    expect(asked()).toEqual([`GET ${LIST}?&after=${ID}`]);
  });

  it('is only for administrators', async () => {
    answer(200, { roles: ['moderator'] });
    show(<page.default />);
    await screen.findByText(/^На исканията за лични данни отговарят само/u);
    expect(addresses()).toEqual(['/api/v1/profile']);
  });

  it('asks to sign in again when the session is over', async () => {
    answer(200, { roles: ['admin'] });
    answer(401);
    answer(401);
    show(<page.default />);
    expect(await screen.findByRole('link', { name: 'Вход' })).toBeDefined();
  });
});

describe('opening a request', () => {
  it('shows what somebody has written, and moves the focus there', async () => {
    await open(OPENED);
    expect(asked()).toEqual([`POST ${LIST}/${ID}/openings`]);
    for (const text of ['Вера', 'vera@example.com', 'Искам да видя всичко.', 'Благодаря!']) {
      expect(screen.getByText(text)).toBeDefined();
    }
    expect(screen.queryByText('Нашият отговор')).toBeNull();
    expect(screen.queryByText('Съобщи за смърт')).toBeNull();
    expect(document.activeElement?.textContent).toContain('Искане 3F2A-91BC');
    expect(await accessibilityProblems(document.body)).toEqual([]);

    answer(200, { requests: [LISTED], next: null });
    press('Към всички искания');
    await screen.findByRole('button', { name: 'Отвори искане 3F2A-91BC' });
  });

  it('shows one that is over with our answer, and nothing more to do', async () => {
    const extendedBecause = 'Търсим в стария архив.';
    const words = 'Изпратихме копието.';
    await open({
      ...FAMILY,
      closedAt: '2026-12-20T10:00:00.000Z',
      ...{ outcome: 'done', answer: words, extendedBecause, canExtend: false },
    });
    expect(screen.getByText('изпълнено на 20 декември 2026 г.')).toBeDefined();
    expect(screen.getByText(words)).toBeDefined();
    expect(screen.getByText(extendedBecause)).toBeDefined();
    for (const title of ['Отговори', 'Поискай още време', 'Съобщи за смърт']) {
      expect(screen.queryByText(title)).toBeNull();
    }
  });

  it.each([
    [404, 'Това искане вече го няма.'],
    [429, 'Това бяха много опити наведнъж. Почакай малко и опитай пак.'],
    [500, /^Не успяхме\. Опитай пак\./u],
  ])('says what is wrong after answer %d', async (status, words) => {
    await enter();
    answer(status);
    press('Отвори искане 3F2A-91BC');
    expect(await alert()).toMatch(words);
  });

  it('asks who is there when the session is over', async () => {
    await enter();
    answer(401);
    answer(401);
    press('Отвори искане 3F2A-91BC');
    expect(await screen.findByRole('link', { name: 'Вход' })).toBeDefined();
  });

  it('offers the one from the record, and opens it only when asked', async () => {
    location.hash = OTHER_ID;
    await enter([]);
    expect(addresses()).toHaveLength(2);
    answer(200, { ...OPENED, ...OTHER });
    press('Отвори искане 7C04-D2E1');
    await screen.findByText('Искане 7C04-D2E1');
    expect(asked()).toEqual([`POST ${LIST}/${OTHER_ID}/openings`]);
  });

  it('leads to the others who ask about the same person', async () => {
    await open({ ...FAMILY, others: [{ id: OTHER_ID, number: '7C04-D2E1' }] });
    expect(screen.getByText(/^И други чакат отговор за същия човек\./u)).toBeDefined();
    answer(200, { ...FAMILY, ...OTHER });
    press('Отвори искане 7C04-D2E1');
    await screen.findByText('Искане 7C04-D2E1');
  });
});

describe('asking for more time', () => {
  it('sends the reason, and says that the person has a letter', async () => {
    await open(OPENED);
    unfold('Поискай още време');
    fill('Защо ни трябва още време', 'Търсим в стария архив.');
    answer(200);
    press('Удължи срока');
    await expectAll('Срокът е удължен. Писахме на човека защо.');
    expect(addresses()).toContain(`${LIST}/${ID}/extension`);
  });

  it('keeps an ЕГН out of the letter', async () => {
    await open(OPENED);
    unfold('Поискай още време');
    fill('Защо ни трябва още време', 'Търсим 7523169263.');
    press('Удължи срока');
    await screen.findByText('Провери обяснението. Без ЕГН, моля.');
    expect(asked()).toEqual([`POST ${LIST}/${ID}/openings`]);
  });

  it('is not there when it is too late for it', async () => {
    await open({ ...OPENED, canExtend: false });
    expect(screen.queryByText('Поискай още време')).toBeNull();
  });
});

describe('answering', () => {
  it('sends what we decided and our words', async () => {
    await open(OPENED);
    unfold('Отговори');
    expect(screen.queryByText(/^Копието за близките още не е направено/u)).toBeNull();
    expect(screen.queryByText(/^Ако изпълниш искането, профилът се изтрива/u)).toBeNull();
    expect(screen.getByText(/само на vera@example\.com/u)).toBeDefined();
    fill('Какво решихме', 'done');
    fill('Отговорът ни', 'Изпратихме копието.');
    answer(409);
    press('Изпрати отговора');
    expect(await alert()).toBe('Това искане вече има отговор.');
    expect(asked()).toEqual([
      `POST ${LIST}/${ID}/answer`,
      { outcome: 'done', text: 'Изпратихме копието.' },
    ]);
    answer(200);
    press('Изпрати отговора');
    await expectAll('Готово. Отговорът тръгна. Изтрий писмата по искането от пощата на екипа.');
  });

  it('wants a decision, because nothing is decided by itself', async () => {
    await open(OPENED);
    unfold('Отговори');
    fill('Отговорът ни', 'Изпратихме копието.');
    press('Изпрати отговора');
    const outcome = screen.getByLabelText<HTMLSelectElement>('Какво решихме');
    expect(outcome.validity.valueMissing).toBe(true);
    expect(asked()).toEqual([`POST ${LIST}/${ID}/openings`]);
  });

  it('keeps an ЕГН out of the letter', async () => {
    await open(OPENED);
    unfold('Отговори');
    fill('Какво решихме', 'refused');
    fill('Отговорът ни', 'За 7523169263 нямаме нищо.');
    press('Изпрати отговора');
    await screen.findByText('Провери отговора. Без ЕГН, моля.');
  });

  it.each([
    ['is missing', null, true],
    ['is made', '2026-12-21T10:00:00.000Z', false],
  ])('warns before the account goes if the copy %s', async (_, copiedAt, isWarned) => {
    await open({ ...FAMILY, deceased: [{ ...REPORTED, copiedAt }] });
    unfold('Отговори');
    const warning = screen.queryByText(/^Копието за близките още не е направено/u);
    expect(warning !== null).toBe(isWarned);
    expect(screen.getByText(/^Ако изпълниш искането, профилът се изтрива/u)).toBeDefined();
  });
});

describe('the account of somebody who has died', () => {
  /** Opens the family's request and finds the account of whoever has died. */
  async function found(member: FoundMember, request = FAMILY) {
    await open(request);
    unfold('Съобщи за смърт');
    fill('Имейл, телефон или номер на профил', 'stoyan@example.com');
    answer(200, { member });
    press('Търси');
    await screen.findByText('Профил');
  }

  it('is reported only after a second question, and then waits for an objection', async () => {
    await found(FOUND);
    const link = screen.getByRole('link', { name: 'Отвори го в нов раздел и сравни' });
    expect(link.getAttribute('href')).toBe(`/ekip#${STOYAN}`);
    press('Съобщи за смъртта');
    expect(dialog().getByText(/ще чакаме 14 дни за възражение/u)).toBeDefined();
    answer(200, { leavesAt: REPORTED.leavesAt });
    press('Съобщи за смъртта', dialog());
    await screen.findByText('Записано. Писахме на профила.');
    expect(asked()).toEqual([`POST ${LIST}/${ID}/deaths`, { member: STOYAN }]);
    expect(screen.getByText('може да възрази до 4 януари 2027 г.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Направи копие за близките' })).toBeNull();
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('can be left alone after the second question', async () => {
    await found(FOUND);
    press('Съобщи за смъртта');
    press('Затвори', dialog());
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(asked()[0]).toBe('POST /api/v1/staff/member-searches');
  });

  it.each([
    ['your own', { ...FOUND, isYou: true }, FAMILY, 'Това е твоят профил.'],
    [
      'reported already',
      FOUND,
      { ...FAMILY, deceased: [{ ...REPORTED, copiedAt: null }] },
      'Смъртта вече е съобщена по това искане.',
    ],
  ])('is not reported if it is %s', async (_, member, request, words) => {
    await found(member, request);
    expect(screen.getByText(words)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Съобщи за смъртта' })).toBeNull();
  });

  it('says that something has changed when the account is gone', async () => {
    await found(FOUND);
    press('Съобщи за смъртта');
    answer(404);
    answer(200, { roles: ['admin'] });
    press('Съобщи за смъртта', dialog());
    await screen.findByText(/^Нещо по искането или по профила се е сменило/u);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('gives its copy after two weeks, and the copy keeps the focus', async () => {
    const deceased = [{ ...REPORTED, leavesAt: '2026-12-20T10:00:00.000Z', canCopy: true }];
    await open({ ...FAMILY, deceased: deceased.map((one) => ({ ...one, copiedAt: null })) });
    expect(screen.getByText('14-те дни минаха, направи копието')).toBeDefined();
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:copy');
    const entries = [[{ title: 'Име', text: 'Стоян Примеров' }]];
    const sections = [{ name: 'profile', title: 'Профил', more: false, entries }];
    answer(200, { madeAt: '2026-12-22T07:00:00.000Z', sections });
    press('Направи копие за близките');
    await screen.findByText(/^Готово\. Прочети го, преди да го изпратиш/u);
    expect(asked()).toEqual([`POST ${LIST}/${ID}/copies`, { member: STOYAN }]);
    expect(document.activeElement?.textContent).toMatch(/^Готово\. Прочети го/u);
    expect(screen.getByText('копието е направено на 22 декември 2026 г.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Запази като файл' }).getAttribute('href')).toBe(
      'blob:copy',
    );
    expect(screen.queryByText(/^Копието за близките още не е направено/u)).toBeNull();
  });

  it.each([
    ['the time is over but the wish is another', '2026-12-20T10:00:00.000Z', '14-те дни минаха'],
    ['nothing waits any more', null, 'нищо не чака: профилът остава или вече е изтрит'],
  ])('has no copy when %s', async (_, leavesAt, words) => {
    await open({ ...FAMILY, deceased: [{ ...REPORTED, leavesAt, copiedAt: null }] });
    expect(screen.getByText(words)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Направи копие за близките' })).toBeNull();
  });
});
