// @vitest-environment jsdom
import { TAKE_BACK_DAYS } from '@rodnapamet/domain';
import { teachDialogs } from '@rodnapamet/ui/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { show } from '../../tests/show.tsx';
import { WaysIn } from './WaysIn.tsx';

const EMAIL = 'ana@example.org';
const NUMBER = '+359881234567';
const PASSWORD = 'три синджира роби';
const HOW = 'С тях влизаш';

const answers = vi.fn<typeof fetch>();
const replace = vi.fn();

beforeAll(teachDialogs);
beforeEach(() => {
  localStorage.clear();
  answers.mockReset();
  replace.mockReset();
  vi.stubGlobal('fetch', answers);
  vi.stubGlobal('location', { replace });
});

const answer = (status: number, body: object = {}) =>
  answers.mockResolvedValueOnce(Response.json(body, { status }));

const account = (own: object = {}) => ({
  email: EMAIL,
  phone: null,
  hasPassword: true,
  canChangeUntil: '2026-05-24T10:15:00.000Z',
  ...own,
});

/** The page as a member sees it, once it knows them. */
async function open(own: object = {}) {
  answer(200, account(own));
  show(<WaysIn>{HOW}</WaysIn>);
  await screen.findAllByRole('term');
}
const rows = () =>
  screen
    .getAllByRole('term')
    .map(({ parentElement: row }) =>
      [...(row?.querySelectorAll('dt, dd > div, button') ?? [])].map((part) => part.textContent),
    );
const row = (name: string) => rows().find(([first]) => first === name);
const press = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const sheet = () => within(screen.getByRole('dialog'));
const say = (label: string, value: string) => {
  fireEvent.change(sheet().getByLabelText(label), { target: { value } });
};
const submit = () => fireEvent.submit(sheet().getByRole('form'));
/** Method, address and content of every request but the first. */
const asked = () =>
  answers.mock.calls
    .slice(1)
    .map(([to, how]) => [
      `${how?.method ?? ''} ${to as string}`,
      ...(how?.body ? [JSON.parse(how.body as string) as object] : []),
    ]);
const news = (words: RegExp) =>
  waitFor(() => {
    const places = screen.getAllByRole('status').map((place) => place.textContent);
    expect(places.join('\n')).toMatch(words);
  });
const isClosed = () => screen.queryByRole('dialog') === null;

describe('what a member signs in with', () => {
  it('stands in one list, with what can be done about it', async () => {
    await open();
    expect(rows()).toEqual([
      ['Имейл', EMAIL, 'Смени'],
      ['Мобилен телефон', 'Няма', 'Добави'],
      ['Тайна дума', 'Избрана', 'Смени'],
    ]);
    expect(screen.getByText(HOW)).toBeDefined();
  });

  it('can go away only while something else is left', async () => {
    await open({ phone: NUMBER, hasPassword: false });
    expect(rows()).toEqual([
      ['Имейл', EMAIL, 'Смени', 'Премахни'],
      ['Мобилен телефон', NUMBER, 'Смени', 'Премахни'],
      ['Тайна дума', 'Няма', 'Добави'],
    ]);
  });

  it('has no password without an address', async () => {
    await open({ email: null, phone: NUMBER, hasPassword: false });
    expect(rows()).toEqual([
      ['Имейл', 'Няма', 'Добави'],
      ['Мобилен телефон', NUMBER, 'Смени'],
      ['Тайна дума', 'Може само заедно с имейл'],
    ]);
  });

  it('is not shown to anybody else', async () => {
    answer(401);
    show(<WaysIn>{HOW}</WaysIn>);
    const door = await screen.findByRole('link', { name: 'Вход' });
    expect(door.getAttribute('href')).toBe('/#Login');
    expect(screen.queryByText(HOW)).toBeNull();
  });

  it('can be looked for again', async () => {
    answer(500);
    show(<WaysIn>{HOW}</WaysIn>);
    await screen.findByText('Не успяхме да намерим данните ти.');
    answer(200, account());
    press('Опитай пак');
    expect(await screen.findByText(EMAIL)).toBeDefined();
  });
});

describe('some time after the sign-in', () => {
  const later = { canChangeUntil: null };

  it.each([
    ['an address', {}, '/#Login'],
    ['a telephone', { email: null, phone: NUMBER, hasPassword: false }, '/vhod-s-telefon'],
  ])('nothing can be changed before a new one, with %s', async (_, own, door) => {
    await open({ ...own, ...later });
    expect(rows().map(({ length }) => length)).toEqual([2, 2, 2]);
    expect(screen.queryByRole('button', { name: 'Смени: Имейл' })).toBeNull();
    expect(screen.getByText(/първо влез отново.*15 минути/u)).toBeDefined();
    answer(200);
    press('Влез отново');
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith(door);
    });
    expect(asked()).toEqual([['DELETE /api/v1/sessions/current']]);
  });

  it('says so if the old session stays open', async () => {
    await open(later);
    answer(500);
    press('Влез отново');
    await news(/Не успяхме/u);
    expect(replace).not.toHaveBeenCalled();
  });
});

describe('a new address', () => {
  it('counts once its code has come back', async () => {
    await open();
    press('Смени: Имейл');
    expect(sheet().getByText(new RegExp(`${TAKE_BACK_DAYS} дни`, 'u'))).toBeDefined();
    say('Имейл', 'ana@example.net');
    answer(202);
    submit();
    await sheet().findByLabelText('Код от писмото');
    expect(document.activeElement).toBe(sheet().getByLabelText('Код от писмото'));
    expect(sheet().getByText(/ana@example\.net/u)).toBeDefined();
    say('Код от писмото', '123456');
    answer(200);
    answer(200, account({ email: 'ana@example.net' }));
    submit();

    await news(/Вече влизаш с този имейл/u);
    expect(isClosed()).toBe(true);
    expect(await screen.findByText('ana@example.net')).toBeDefined();
    const id = expect.stringMatching(/^[\da-f-]{36}$/u) as string;
    const [first, second] = asked();
    expect(first).toEqual([
      'POST /api/v1/account/contact-codes',
      { id, kind: 'email', email: 'ana@example.net' },
    ]);
    expect(second).toEqual([
      'PUT /api/v1/account/contact',
      { id: (first?.[1] as { id: string }).id, code: '123456' },
    ]);
  });

  it('may not hold an ЕГН, and then it stays here', async () => {
    await open();
    press('Смени: Имейл');
    say('Имейл', '7523169263@example.org');
    submit();
    expect(sheet().getByText(/има ЕГН/u)).toBeDefined();
    expect(asked()).toEqual([]);
  });

  it.each([
    [400, { error: { fields: ['body.email'] } }, /Провери имейла/u],
    [409, {}, /към друг профил или доскоро беше.*dom@rodnapamet\.bg/u],
    [500, {}, /Нещо се обърка/u],
  ])('is refused in place: %s', async (status, body, words) => {
    await open();
    press('Смени: Имейл');
    say('Имейл', 'ana@example.net');
    answer(status, body);
    submit();
    expect(await sheet().findByText(words)).toBeDefined();
  });

  it('waits for a new sign-in if the last one is too long ago by now', async () => {
    await open();
    press('Смени: Имейл');
    say('Имейл', 'ana@example.net');
    answer(401);
    answer(200, account({ canChangeUntil: null }));
    submit();
    expect(await screen.findByRole('button', { name: 'Влез отново' })).toBeDefined();
    expect(isClosed()).toBe(true);
  });

  it('is forgotten when the sheet closes', async () => {
    await open();
    press('Смени: Имейл');
    say('Имейл', 'ana@example.net');
    press('Затвори');
    expect(isClosed()).toBe(true);
    press('Смени: Имейл');
    expect(sheet().getByLabelText<HTMLInputElement>('Имейл').value).toBe('');
  });
});

describe('a telephone', () => {
  it('can be added, and nobody else hears of it', async () => {
    await open();
    press('Добави: Мобилен телефон');
    expect(sheet().getByText(/съобщение с код/u)).toBeDefined();
    expect(sheet().queryByText(/стария номер/u)).toBeNull();
    say('Мобилен телефон', '02 987 65 43');
    submit();
    expect(sheet().getByText(/не е български мобилен/u)).toBeDefined();
    say('Мобилен телефон', '088 123 45 67');
    answer(202);
    submit();
    await sheet().findByLabelText('Код от съобщението');
    say('Код от съобщението', '123456');
    answer(200);
    answer(200, account({ phone: NUMBER }));
    submit();
    await news(/Вече влизаш и с този телефон/u);
    expect(await screen.findByText(NUMBER)).toBeDefined();
  });
});

describe('a password', () => {
  it('is chosen twice', async () => {
    await open();
    press('Смени: Тайна дума');
    expect(sheet().getByText(/другите си устройства/u)).toBeDefined();
    say('Тайна дума', PASSWORD);
    say('Повтори тайната дума', PASSWORD);
    answer(200);
    answer(200, account());
    submit();
    await news(/Новата тайна дума е избрана/u);
    expect(isClosed()).toBe(true);
    expect(asked()[0]).toEqual(['PUT /api/v1/account/password', { password: PASSWORD }]);
  });

  it('waits for a new sign-in too', async () => {
    await open();
    press('Смени: Тайна дума');
    say('Тайна дума', PASSWORD);
    say('Повтори тайната дума', PASSWORD);
    answer(401);
    answer(200, account({ canChangeUntil: null }));
    submit();
    expect(await screen.findByRole('button', { name: 'Влез отново' })).toBeDefined();
    expect(isClosed()).toBe(true);
  });
});

describe('taking something away', () => {
  const both = { phone: NUMBER };

  it.each([
    ['Имейл', 'email', /само с телефона/u, { email: null, phone: NUMBER, hasPassword: false }],
    ['Мобилен телефон', 'phone', /само с имейла/u, {}],
  ])('asks first: %s', async (label, kind, question, rest) => {
    await open(both);
    press(`Премахни: ${label}`);
    expect(sheet().getByText(question)).toBeDefined();
    answer(200);
    answer(200, account(rest));
    fireEvent.click(sheet().getByRole('button', { name: 'Премахни' }));
    await news(/премахнат/u);
    expect(isClosed()).toBe(true);
    expect(asked()[0]).toEqual([`DELETE /api/v1/account/contacts/${kind}`]);
    await waitFor(() => {
      expect(row(label)).toContain('Няма');
    });
    // The button that opened the sheet is gone, but the reader is still where the list begins.
    expect(document.activeElement).toBe(screen.getAllByRole('term')[0]?.closest('[tabindex]'));
  });

  it('says if it did not work, and can be tried again', async () => {
    await open(both);
    press('Премахни: Имейл');
    answer(500);
    fireEvent.click(sheet().getByRole('button', { name: 'Премахни' }));
    expect(await sheet().findByText('Не успяхме. Опитай пак.')).toBeDefined();
    answer(401);
    answer(200, account({ ...both, canChangeUntil: null }));
    fireEvent.click(sheet().getByRole('button', { name: 'Премахни' }));
    expect(await screen.findByRole('button', { name: 'Влез отново' })).toBeDefined();
    expect(isClosed()).toBe(true);
  });
});
