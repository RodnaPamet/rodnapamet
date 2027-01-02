// @vitest-environment jsdom
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as page from '../../app/[locale]/moyat-profil/danni/page.tsx';
import { show } from '../../tests/show.tsx';

const LEAVE = 'Изтрий профила ми';
const STAY = 'Профилът ми да остане';
/** In Bulgaria the next day has begun. */
const LEAVING = { leavesAt: '2026-06-07T22:30:00.000Z' };
const REMAINS = 'Какво да стане със записите ти, които всички виждат?';
const GOES = 'На 8 юни 2026 г. ще изтрием профила ти и всичко в него.';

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
  email: 'ana@example.org',
  phone: null,
  hasPassword: true,
  secondStep: null,
  passkeys: [],
  canChangeUntil: '2026-05-24T10:15:00.000Z',
  leavesAt: null,
  itemsStay: false,
  itemsThatMayStay: 0,
  ...own,
});
const button = (name: string) => screen.findByRole('button', { name });
const press = async (name: string) => {
  fireEvent.click(await button(name));
};
/** Asks for the account to go, up to the last question. */
async function almostLeave() {
  await press(LEAVE);
  return within(await screen.findByRole('dialog', { name: 'Изтриване на профила' }));
}
const sure = (dialog: Awaited<ReturnType<typeof almostLeave>>) => {
  fireEvent.click(dialog.getByRole('button', { name: LEAVE }));
};
/** Method and address of every request but the first. */
const asked = () =>
  answers.mock.calls.slice(1).map(([to, how]) => `${how?.method ?? 'GET'} ${to as string}`);

describe('members who want to leave us', () => {
  it('hear what goes and what stays, before anything happens', async () => {
    answer(200, account());
    show(<page.default />);
    const dialog = await almostLeave();
    expect(dialog.getByText(/всичко в него след 14 дни/u)).toBeDefined();
    expect(screen.getByText(/Остават само записите за съгласията ти/u)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Данни в профила ти' }).getAttribute('href')).toBe(
      '/lichni-danni/profil',
    );
    expect(asked()).toEqual([]);
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('see the day, and can think again', async () => {
    answer(200, account());
    show(<page.default />);
    const dialog = await almostLeave();
    answer(200);
    answer(200, account(LEAVING));
    sure(dialog);
    const words = await screen.findByText(GOES);
    expect(document.activeElement?.contains(words)).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(asked()).toEqual(['POST /api/v1/account/departure', 'GET /api/v1/account']);
    expect(await accessibilityProblems(document.body)).toEqual([]);

    answer(200);
    await press(STAY);
    const stays = await screen.findByText('Готово. Профилът ти остава.');
    expect(document.activeElement?.contains(stays)).toBe(true);
    expect(asked().at(-1)).toBe('DELETE /api/v1/account/departure');
    expect(screen.queryByText(GOES)).toBeNull();
    // The question from before does not come back.
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await button(LEAVE)).toBeDefined();
  });

  it('say what becomes of what everybody sees', async () => {
    answer(200, account({ itemsThatMayStay: 3 }));
    show(<page.default />);
    const dialog = await almostLeave();
    expect(dialog.getByRole('group', { name: REMAINS })).toBeDefined();
    expect(dialog.getByText(/^Брой: 3\. Написаното в тях остава/u)).toBeDefined();
    // Nothing is chosen for them.
    expect(dialog.getAllByRole('radio', { checked: false })).toHaveLength(2);
    expect(await accessibilityProblems(document.body)).toEqual([]);
    sure(dialog);
    expect(await dialog.findByText('Избери какво да стане с тях.')).toBeDefined();
    expect(asked()).toEqual([]);

    fireEvent.click(dialog.getByRole('radio', { name: /Да останат в архива без името ми/u }));
    answer(200);
    answer(200, account({ ...LEAVING, itemsStay: true, itemsThatMayStay: 3 }));
    sure(dialog);
    expect(
      await screen.findByText(/^На 8 юни 2026 г\. .* остават в архива без името ти\.$/u),
    ).toBeDefined();
    expect(asked()[0]).toBe('POST /api/v1/account/departure?items=stay');
  });

  it('can have everything deleted', async () => {
    answer(200, account({ itemsThatMayStay: 1 }));
    show(<page.default />);
    const dialog = await almostLeave();
    fireEvent.click(dialog.getByRole('radio', { name: 'Да се изтрият заедно с профила ми' }));
    answer(200);
    answer(200, account({ ...LEAVING, itemsThatMayStay: 1 }));
    sure(dialog);
    expect(await screen.findByText(GOES)).toBeDefined();
    expect(asked()[0]).toBe('POST /api/v1/account/departure');
  });

  it('sign in again first if that was a while ago', async () => {
    answer(200, account({ canChangeUntil: null }));
    show(<page.default />);
    await button('Влез отново');
    expect(screen.queryByRole('button', { name: LEAVE })).toBeNull();
    answer(500);
    await press('Влез отново');
    expect(await screen.findByText('Не успяхме. Опитай пак.')).toBeDefined();
    expect(replace).not.toHaveBeenCalled();
    answer(200);
    await press('Влез отново');
    await waitFor(() => {
      expect(replace).toHaveBeenCalledExactlyOnceWith('/#Login');
    });
  });

  it('hear so when the time for that has passed meanwhile', async () => {
    answer(200, account());
    show(<page.default />);
    const dialog = await almostLeave();
    answer(401);
    answer(200, account({ canChangeUntil: null }));
    sure(dialog);
    await button('Влез отново');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('can try again when it did not work', async () => {
    answer(200, account());
    show(<page.default />);
    const dialog = await almostLeave();
    answer(500);
    sure(dialog);
    expect(await dialog.findByText('Не успяхме. Опитай пак.')).toBeDefined();
    fireEvent.click(dialog.getByRole('button', { name: 'Затвори' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(await button(LEAVE)).toBeDefined();
  });
});

describe('members who are about to go', () => {
  it('can stay without a fresh sign-in', async () => {
    answer(200, account({ ...LEAVING, canChangeUntil: null }));
    show(<page.default />);
    expect(await screen.findByText(GOES)).toBeDefined();
    answer(500);
    await press(STAY);
    expect(await screen.findByText('Не успяхме. Опитай пак.')).toBeDefined();

    let done: (answer: Response) => void = () => undefined;
    answers.mockReturnValueOnce(new Promise((resolve) => (done = resolve)));
    await press(STAY);
    expect(screen.queryByText('Не успяхме. Опитай пак.')).toBeNull();
    await press('Записваме…');
    expect(asked()).toHaveLength(2);
    done(Response.json({}));
    expect(await screen.findByText('Готово. Профилът ти остава.')).toBeDefined();
  });

  it('hear when they are no longer signed in', async () => {
    answer(200, account(LEAVING));
    show(<page.default />);
    await button(STAY);
    answer(401);
    answer(401);
    await press(STAY);
    expect(await screen.findByRole('link', { name: 'Вход' })).toBeDefined();
    expect(screen.queryByText(GOES)).toBeNull();
  });
});

it('shows nothing to others, and can look again', async () => {
  answer(500);
  show(<page.default />);
  expect(await screen.findByText('Не успяхме да отворим профила ти.')).toBeDefined();
  answer(200, account());
  await press('Опитай пак');
  expect(await button(LEAVE)).toBeDefined();
});
