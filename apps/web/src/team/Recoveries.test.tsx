// @vitest-environment jsdom
import type { ListedRecoveries, OpenedMember } from '@rodnapamet/contracts';
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as page from '../../app/[locale]/ekip/izgubeni-profili/page.tsx';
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

type Listed = ListedRecoveries['recoveries'][number];

const ID = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b11';
const RADA = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b12';
const GONE = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b13';
const LIST = '/api/v1/staff/recoveries';
const ASKED: Listed = {
  id: ID,
  member: RADA,
  isYours: false,
  state: 'asked',
  until: null,
  opened: {
    at: '2026-12-13T08:00:00.000Z',
    by: { id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b14', name: 'Ива' },
    check: 'knows_account',
  },
  isOpenedByYou: false,
  objectedAt: null,
  approved: null,
  ended: null,
};
const REFUSED: Listed = { ...ASKED, state: 'refused', objectedAt: '2026-12-15T08:00:00.000Z' };
const READY: Listed = {
  ...ASKED,
  state: 'ready',
  until: '2027-01-13T08:00:00.000Z',
  approved: { at: '2026-12-14T08:00:00.000Z', by: { id: GONE, name: null }, check: 'seen' },
};
const OPENED: OpenedMember = {
  id: RADA,
  since: '2026-03-01T10:00:00.000Z',
  language: 'bg',
  email: 'rada@example.com',
  phone: null,
  name: 'Рада',
  age: 'grown',
  entrance: {
    hasPassword: true,
    appSince: null,
    recoveryCodesLeft: 0,
    passkeys: 0,
    providers: [],
  },
  lastUsedAt: null,
  roles: [],
  leavesAt: null,
  isDeathReported: false,
  suspension: null,
  recovery: { id: ID, email: 'rada.new@example.com', phone: null },
};
const REASON = 'Връщаме изгубен профил';
const NOBODY = 'Сега не връщаме нито един профил.';
const CONFIRM = 'Потвърди като втори човек';

/** The page for a moderator, with the accounts that we give back. */
async function enter(recoveries: readonly Listed[], next: string | null = null) {
  answer(200, { roles: ['moderator'] });
  answer(200, { recoveries, next });
  show(<page.default />);
  await screen.findByRole('button', { name: 'Покажи приключените' });
  await waitFor(() => {
    expect(screen.queryByText('Четем кои профили връщаме…')).toBeNull();
  });
}

async function look(recovery: Listed) {
  await enter([recovery]);
  press(`Виж: ${RADA}`);
  await screen.findByRole('button', { name: 'Към всички изгубени профили' });
}

/** Opens the account, because nobody confirms what they have not seen. */
async function openAccount(member: OpenedMember = OPENED) {
  unfold(CONFIRM);
  fill('Причина', REASON);
  answer(201, member);
  press('Отвори');
  await screen.findByRole('form', { name: CONFIRM });
}

/** Afterwards the list is read again, and what happened is said below it. */
async function expectAll(words: string) {
  answer(200, { recoveries: [], next: null });
  await screen.findByText(words);
  await screen.findByText(NOBODY);
}

describe('the lost accounts', () => {
  it('are shown to all of our team, with who began', async () => {
    await enter([ASKED, READY]);
    expect(screen.getByText('Чака втори човек от екипа')).toBeDefined();
    expect(screen.getByText('Може да се върне до 13 януари 2027 г.')).toBeDefined();
    const opened = 'Започнато: 13 декември 2026 г., Ива, верни отговори за профила';
    expect(screen.getAllByText(opened)).toHaveLength(2);
    expect(addresses()[1]).toBe(`${LIST}?`);
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('that are done with are shown when somebody asks for them', async () => {
    await enter([]);
    expect(screen.getByText(NOBODY)).toBeDefined();
    const ended = { at: '2026-12-20T08:00:00.000Z', by: READY.opened.by };
    answer(200, { recoveries: [{ ...READY, state: 'dropped', until: null, ended }], next: null });
    press('Покажи приключените');
    await screen.findByText('Не е върнат');
    expect(asked()).toEqual([`GET ${LIST}?ended=yes`]);

    press(`Виж: ${RADA}`);
    await screen.findByText('20 декември 2026 г., Ива');
    expect(screen.queryByText(CONFIRM)).toBeNull();
    expect(screen.queryByText('Върни профила')).toBeNull();
    expect(screen.queryByText('Откажи връщането')).toBeNull();

    answer(200, { recoveries: [], next: null });
    press('Към всички изгубени профили');
    await screen.findByText('Още няма приключени.');
    answer(200, { recoveries: [], next: null });
    press('Покажи онези, които още вървят');
    await screen.findByText(NOBODY);
  });

  it('are nobody else’s business', async () => {
    answer(200, { roles: [] });
    show(<page.default />);
    await screen.findByText(/^Тази страница е за екипа ни/u);
    expect(addresses()).toHaveLength(1);
  });
});

describe('a lost account', () => {
  it('shows who did what, and how they knew', async () => {
    await look(READY);
    expect(screen.getByText('13 декември 2026 г., Ива, верни отговори за профила')).toBeDefined();
    // Whoever has left us has no name here any more.
    const approved = `14 декември 2026 г., ${GONE}, познава го някой от екипа`;
    expect(screen.getByText(approved)).toBeDefined();
    const link = screen.getByRole('link', { name: RADA });
    expect(link.getAttribute('href')).toBe(`/ekip#${RADA}`);
    expect(document.activeElement?.textContent).toContain('Може да се върне');
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('is confirmed by somebody else, who has seen the new way in', async () => {
    await look(ASKED);
    expect(screen.queryByRole('form', { name: CONFIRM })).toBeNull();
    expect(screen.queryByText('Върни профила')).toBeNull();
    await openAccount();
    expect(asked()).toEqual([
      `POST /api/v1/staff/members/${RADA}/openings`,
      { purpose: 'recovery', reason: REASON },
    ]);
    expect(screen.getByText('rada.new@example.com')).toBeDefined();
    expect(screen.queryByText(/^Някой е казал „не“/u)).toBeNull();
    expect(await accessibilityProblems(document.body)).toEqual([]);

    const before = addresses().length;
    press('Потвърди');
    const check = screen.getByLabelText<HTMLSelectElement>('Как знаем чий е профилът');
    expect(check.validity.valueMissing).toBe(true);
    expect(addresses()).toHaveLength(before);

    fill('Как знаем чий е профилът', 'old_contact');
    answer(200);
    press('Потвърди');
    expect(asked()).toEqual([
      `POST ${LIST}/${ID}/approval`,
      { check: 'old_contact', knowsObjection: false },
    ]);
    await expectAll('Потвърдено. Писахме на човека, че има 7 дни да каже „не“.');
  });

  it('may go to a telephone', async () => {
    await look(ASKED);
    await openAccount({ ...OPENED, recovery: { id: ID, email: null, phone: '+359888123456' } });
    expect(screen.getByText('+359888123456')).toBeDefined();
  });

  it('is confirmed again after a “no”, by somebody who knows of it', async () => {
    await look(REFUSED);
    expect(screen.getByText('15 декември 2026 г.')).toBeDefined();
    await openAccount();
    expect(screen.getByText(/^Някой е казал „не“/u)).toBeDefined();
    expect(asked()).toHaveLength(2);
    fill('Как знаем чий е профилът', 'seen');
    answer(409);
    press('Потвърди');
    expect(await alert()).toBe('Нещо се е сменило междувременно. Виж списъка отново.');
    expect(asked()[1]).toEqual({ check: 'seen', knowsObjection: true });
  });

  it('needs a second person', async () => {
    await look({ ...ASKED, isOpenedByYou: true });
    const words = 'Започнато е от теб, затова потвърждава друг човек от екипа.';
    expect(screen.getByText(words)).toBeDefined();
    expect(screen.queryByText(CONFIRM)).toBeNull();
    expect(screen.getByRole('button', { name: 'Откажи връщането' })).toBeDefined();
  });

  it('is for others to decide when it is one’s own', async () => {
    await look({ ...READY, isYours: true });
    expect(screen.getByText(/^Това е твоят профил/u)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Върни профила' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Откажи връщането' })).toBeNull();
  });

  it('goes back to its owner after the week', async () => {
    await look(READY);
    expect(screen.queryByText(CONFIRM)).toBeNull();
    press('Върни профила');
    expect(screen.getByText(/Първо виж в пощата на екипа/u)).toBeDefined();
    expect(await accessibilityProblems(document.body)).toEqual([]);
    answer(409);
    press('Върни профила', dialog());
    expect(await alert()).toMatch(/^Или нещо се е сменило междувременно/u);
    answer(200);
    press('Върни профила', dialog());
    expect(asked()).toEqual([`POST ${LIST}/${ID}/end`]);
    await expectAll('Профилът е върнат. Писахме на човека как да влезе.');
    expect(addresses().at(-1)).toBe(`${LIST}?`);
    expect(document.activeElement?.textContent).toContain(NOBODY);
  });

  it('can be given up', async () => {
    await look(ASKED);
    press('Откажи връщането');
    press('Затвори', dialog());
    expect(screen.queryByRole('dialog')).toBeNull();
    press('Откажи връщането');
    answer(200);
    press('Откажи връщането', dialog());
    expect(asked()).toEqual([`DELETE ${LIST}/${ID}`]);
    await expectAll('Профилът остава, какъвто беше.');
  });

  it('may have been ended by a colleague in the meantime', async () => {
    await look(ASKED);
    press('Откажи връщането');
    answer(404);
    answer(200, { recoveries: [], next: null });
    answer(200, { roles: ['moderator'] });
    press('Откажи връщането', dialog());
    await screen.findByText('Нещо се е сменило междувременно. Виж списъка отново.');
    await screen.findByText(NOBODY);
    expect(addresses().slice(-2)).toEqual([`${LIST}?`, '/api/v1/profile']);
  });
});
