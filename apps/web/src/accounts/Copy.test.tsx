// @vitest-environment jsdom
import type { AccountCopy } from '@rodnapamet/contracts';
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import * as page from '../../app/[locale]/moyat-profil/danni/page.tsx';
import { show } from '../../tests/show.tsx';

const COPY = 'Направи копие';
const AGAIN = 'Влез отново';
const ACCOUNT = {
  email: 'ana@example.org',
  phone: null,
  hasPassword: true,
  secondStep: null,
  passkeys: [],
  canChangeUntil: '2026-05-24T10:15:00.000Z',
  leavesAt: null,
  itemsStay: false,
  itemsThatMayStay: 0,
};
const WHOLE: AccountCopy = {
  // In Bulgaria the next day has begun.
  madeAt: '2026-05-24T22:30:00.000Z',
  sections: [
    {
      name: 'profile',
      title: 'За теб',
      more: false,
      entries: [[{ name: 'profile.name', title: 'Име', value: 'Ана', text: 'Ана' }]],
    },
    {
      name: 'session',
      title: 'Влизания',
      more: true,
      entries: ['Телефон', 'Компютър'].map((device) => [
        { name: 'session.device', title: 'Устройство', value: device, text: device },
        { name: 'session.both_steps', title: 'С втора стъпка', value: false, text: 'не' },
      ]),
    },
  ],
};

const answers = vi.fn<typeof fetch>();
const files: Blob[] = [];

beforeAll(teachDialogs);
beforeEach(() => {
  localStorage.clear();
  answers.mockReset();
  files.length = 0;
  vi.stubGlobal('fetch', answers);
  // jsdom has no files with an address.
  URL.createObjectURL = (file) => `blob:https://site.invalid/${files.push(file as Blob)}`;
});

const answer = (status: number, body: object = {}) =>
  answers.mockResolvedValueOnce(Response.json(body, { status }));
const press = async (name: string) => {
  fireEvent.click(await screen.findByRole('button', { name }));
};

it('shows members everything that we keep about them', async () => {
  answer(200, ACCOUNT);
  show(<page.default />);
  answer(200, WHOLE);
  await press(COPY);

  const done = await screen.findByText('Готово. Ето какво пазим за теб.');
  expect(document.activeElement?.contains(done)).toBe(true);
  const [to, how] = answers.mock.lastCall ?? [];
  expect([how?.method, to, how?.body]).toEqual([
    'POST',
    '/api/v1/account/copy',
    '{"language":"bg"}',
  ]);
  expect(screen.getByText('За теб (1)')).toBeDefined();
  expect(screen.getByText('Влизания (2)')).toBeDefined();
  expect(screen.getAllByText('Устройство')).toHaveLength(2);
  expect(screen.getByText('Компютър')).toBeDefined();
  expect(screen.getByText('Тук са последните 2. За останалите ни пиши.')).toBeDefined();
  expect(screen.getByText(/изпратени без вход в профила, не са тук/u)).toBeDefined();
  expect(await accessibilityProblems(document.body)).toEqual([]);
});

it('gives it to them as a file, exactly as the server said it', async () => {
  answer(200, ACCOUNT);
  show(<page.default />);
  answer(200, WHOLE);
  await press(COPY);

  const link = await screen.findByRole('link', { name: 'Запази като файл' });
  expect(link.getAttribute('href')).toBe('blob:https://site.invalid/1');
  expect(link.getAttribute('download')).toBe('rodnapamet-2026-05-25.json');
  expect(files).toHaveLength(1);
  expect(files[0]?.type).toBe('application/json');
  expect(JSON.parse((await files[0]?.text()) ?? '')).toEqual(WHOLE);
});

it('does not ask twice while it waits', async () => {
  answer(200, ACCOUNT);
  show(<page.default />);
  answers.mockReturnValueOnce(new Promise(() => undefined));
  await press(COPY);
  await press('Събираме данните ти…');
  expect(answers).toHaveBeenCalledTimes(2);
});

it('says why there is no copy', async () => {
  answer(200, ACCOUNT);
  show(<page.default />);
  answer(429);
  await press(COPY);
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Опитите станаха твърде много. Опитай пак след час.',
  );
  answer(500);
  await press(COPY);
  expect(await screen.findByText('Не успяхме. Опитай пак.')).toBeDefined();
});

it('needs a new sign-in if the last one was a while ago', async () => {
  answer(200, ACCOUNT);
  show(<page.default />);
  answer(401);
  answer(200, { ...ACCOUNT, canChangeUntil: null });
  await press(COPY);
  expect(await screen.findByRole('button', { name: AGAIN })).toBeDefined();
  expect(screen.getByText(/^За копие на данните или за изтриване на профила/u)).toBeDefined();
  expect(screen.queryByRole('button', { name: COPY })).toBeNull();
});
