// @vitest-environment jsdom
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import * as page from '../../app/[locale]/ekip/zapis/page.tsx';
import { show } from '../../tests/show.tsx';

const answers = vi.fn<typeof fetch>();

beforeEach(() => {
  localStorage.clear();
  location.hash = '';
  answers.mockReset();
  vi.stubGlobal('fetch', answers);
});

const id = (last: number) =>
  `0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b${last.toString().padStart(2, '0')}`;
const [RADA, BOYAN] = [id(1), id(2)];
const OPENED = {
  id: id(3),
  at: '2026-12-21T15:20:00.000Z',
  action: 'member_opened',
  by: { id: RADA, name: 'Рада' },
  to: BOYAN,
  purpose: 'recovery',
  reason: 'Искане 3F2A-91BC, нов телефон',
};
const BY_ITSELF = {
  ...{ id: id(4), at: '2026-12-21T03:00:00.000Z', action: 'roles_changed' },
  ...{ by: null, to: RADA, purpose: null, reason: null },
};
const UNKNOWN = {
  ...BY_ITSELF,
  ...{ id: id(5), action: 'something_new', by: { id: RADA, name: null } },
};
const REASON = 'Защо: връщане на изгубен профил. Искане 3F2A-91BC, нов телефон';
const OLDER = `/api/v1/staff/acts?&after=${OPENED.id}`;

const answer = (status: number, body: object = {}) =>
  answers.mockResolvedValueOnce(Response.json(body, { status }));
const press = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const addresses = () => answers.mock.calls.map(([to]) => to as string);

/** The page for somebody of our team, with what the record answers first. */
function enter(acts: readonly object[], next: string | null = null) {
  answer(200, { roles: ['moderator'] });
  answer(200, { acts, next });
  show(<page.default />);
}

it('shows who did what, to whom and why', async () => {
  enter([OPENED, BY_ITSELF, UNKNOWN]);
  await screen.findByText(REASON);
  expect(screen.getByText('Данни на профил, отворени от екипа ни')).toBeDefined();
  expect(screen.getByText('21 декември 2026 г. в 17:20')).toBeDefined();
  expect(screen.getByRole('link', { name: 'Рада' }).getAttribute('href')).toBe(`#by-${RADA}`);
  expect(screen.getByRole('link', { name: BOYAN }).getAttribute('href')).toBe(`/ekip#${BOYAN}`);
  expect(screen.getByText('Направил: сайтът сам')).toBeDefined();
  expect(screen.getByText('Something_new')).toBeDefined();
  expect(await accessibilityProblems(document.body)).toEqual([]);
});

it.each([
  [`#to-${BOYAN}`, 'to', `Само каквото се е случило с профил ${BOYAN}.`],
  [`#by-${BOYAN}`, 'by', `Само каквото е направил профил ${BOYAN}.`],
])('shows only what the address %s asks for', async (hash, how, words) => {
  location.hash = hash;
  enter([OPENED]);
  await screen.findByText(REASON);
  expect(screen.getByText(new RegExp(words, 'u'))).toBeDefined();
  expect(addresses()[1]).toBe(`/api/v1/staff/acts?${how}=${BOYAN}`);

  answer(200, { acts: [BY_ITSELF], next: null });
  location.hash = '';
  await screen.findByText('Направил: сайтът сам');
  expect(screen.queryByText(REASON)).toBeNull();
  expect(addresses()[2]).toBe('/api/v1/staff/acts?');
});

it.each(['#of-', '#to-', `#to_${BOYAN}`])('shows everything for the address %s', async (hash) => {
  location.hash = hash;
  enter([]);
  await screen.findByText('Тук още няма нищо.');
  expect(addresses()[1]).toBe('/api/v1/staff/acts?');
});

it('goes on with what is older, also when that fails at first', async () => {
  enter([OPENED], OPENED.id);
  await screen.findByText(REASON);
  answer(500);
  press('Покажи по-стари');
  expect((await screen.findByRole('alert')).textContent).toBe('Не успяхме да прочетем записа.');
  answer(200, { acts: [BY_ITSELF], next: null });
  press('Опитай пак');
  await screen.findByText('Направил: сайтът сам');
  expect(screen.getByText(REASON)).toBeDefined();
  expect(addresses().slice(2)).toEqual([OLDER, OLDER]);
  expect(screen.queryByRole('button', { name: 'Покажи по-стари' })).toBeNull();
});

it('asks to sign in again when the session is over', async () => {
  answer(200, { roles: ['moderator'] });
  answer(401);
  answer(401);
  show(<page.default />);
  expect(await screen.findByRole('link', { name: 'Вход' })).toBeDefined();
});

it('shows nothing that answers an earlier question', async () => {
  answer(200, { roles: ['moderator'] });
  const { promise, resolve } = Promise.withResolvers<Response>();
  answers.mockReturnValueOnce(promise);
  show(<page.default />);
  await screen.findByText('Четем записа…');
  answer(200, { acts: [BY_ITSELF], next: null });
  location.hash = `#to-${BOYAN}`;
  await screen.findByText('Направил: сайтът сам');
  resolve(Response.json({ acts: [OPENED], next: null }));
  await new Promise((passed) => setTimeout(passed));
  expect(screen.queryByText(REASON)).toBeNull();
});
