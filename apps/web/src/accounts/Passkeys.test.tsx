// @vitest-environment jsdom
import { MOST_PASSKEYS } from '@rodnapamet/domain';
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as page from '../../app/[locale]/moyat-profil/klyuchove/page.tsx';
import { teachPasskeys, unwilling } from '../../tests/device.ts';
import { show } from '../../tests/show.tsx';

const ADD = 'Добави на това устройство';
const WISH = { challenge: 'make one' };
const PHONE = {
  id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b',
  device: 'Safari, iPhone',
  since: '2026-03-01T10:00:00.000Z',
  lastUsedAt: '2026-05-24T10:00:00.000Z',
};
const SOMETHING = {
  id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6c',
  device: '',
  since: '2026-04-02T10:00:00.000Z',
  lastUsedAt: null,
};

const answers = vi.fn<typeof fetch>();
const replace = vi.fn();
let device: ReturnType<typeof teachPasskeys>;

beforeAll(teachDialogs);
beforeEach(() => {
  localStorage.clear();
  answers.mockReset();
  replace.mockReset();
  vi.stubGlobal('fetch', answers);
  vi.stubGlobal('location', { replace });
  device = teachPasskeys();
});

const answer = (status: number, body: object = {}) =>
  answers.mockResolvedValueOnce(Response.json(body, { status }));
const account = (passkeys: object[], own: object = {}) => ({
  email: 'ana@example.org',
  phone: null,
  hasPassword: true,
  secondStep: null,
  passkeys,
  canChangeUntil: '2026-05-24T10:15:00.000Z',
  leavesAt: null,
  itemsStay: false,
  itemsThatMayStay: 0,
  ...own,
});

/** The page as a member sees it, once their passkeys are there. */
async function open(passkeys: object[] = [], own: object = {}) {
  answer(200, account(passkeys, own));
  show(<page.default />);
  await screen.findByText(/^Добавяй ключ само/u);
}
const press = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const rows = () =>
  screen
    .queryAllByRole('listitem')
    .map((row) => [...row.querySelectorAll('b, span')].map((part) => part.textContent));
/** Method and address of every request but the first. */
const asked = () =>
  answers.mock.calls.slice(1).map(([to, how]) => `${how?.method ?? 'GET'} ${to as string}`);
const news = (words: RegExp) =>
  waitFor(() => {
    const places = screen.getAllByRole('status').map((place) => place.textContent);
    expect(places.join('\n')).toMatch(words);
  });

describe('the passkeys of a member', () => {
  it('are named by the device that made them', async () => {
    await open([PHONE, SOMETHING]);
    expect(rows()).toEqual([
      ['Safari, iPhone', 'Добавен на 1 март 2026 г.', 'Последно използван на 24 май 2026 г.'],
      ['Непознато устройство', 'Добавен на 2 април 2026 г.'],
    ]);
    expect(screen.queryByText('Още нямаш ключ за достъп.')).toBeNull();
    expect(screen.getByRole('link', { name: 'Начини за вход' }).getAttribute('href')).toBe(
      '/moyat-profil/vhod',
    );
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('are nobody else’s business', async () => {
    answer(401);
    show(<page.default />);
    const door = await screen.findByRole('link', { name: 'Вход' });
    expect(door.getAttribute('href')).toBe('/#Login');
    expect(screen.queryByText(/^Добавяй ключ само/u)).toBeNull();
  });

  it('can be looked for again', async () => {
    answer(500);
    show(<page.default />);
    await screen.findByText('Не успяхме да намерим ключовете ти.');
    answer(200, account([PHONE]));
    press('Опитай пак');
    expect(await screen.findByText('Safari, iPhone')).toBeDefined();
  });

  it('wait for a new sign-in some time after the last one', async () => {
    await open([PHONE], { canChangeUntil: null });
    expect(screen.queryByRole('button', { name: ADD })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Премахни/u })).toBeNull();
    answer(500);
    press('Влез отново');
    expect((await screen.findByRole('alert')).textContent).toMatch(/Не успяхме/u);
    answer(200);
    press('Влез отново');
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith('/#Login');
    });
  });
});

describe('a new passkey', () => {
  it('is made by this device, and we get only the half that checks', async () => {
    await open();
    expect(screen.getByText('Още нямаш ключ за достъп.')).toBeDefined();
    answer(201, WISH);
    answer(201);
    answer(200, account([PHONE]));
    press(ADD);
    await news(/Вече влизаш и с това устройство/u);
    expect(device.create).toHaveBeenCalledWith({ publicKey: WISH });
    expect(JSON.parse(answers.mock.calls[2]?.[1]?.body as string)).toEqual({
      clientDataJSON: 'made',
      authenticatorData: 'here',
      publicKey: 'open',
    });
    expect(await screen.findByText('Safari, iPhone')).toBeDefined();
    expect(asked()).toEqual([
      'POST /api/v1/account/passkey-challenges',
      'POST /api/v1/account/passkeys',
      'GET /api/v1/account',
    ]);
  });

  it('is asked for once at a time', async () => {
    await open();
    answers.mockReturnValue(new Promise(() => undefined));
    press(ADD);
    press('Един момент…');
    expect(asked()).toHaveLength(1);
  });

  it.each([
    ['was stopped', 'NotAllowedError', /Устройството не направи ключ/u],
    ['has one already', 'InvalidStateError', /вече има ключ за профила ти/u],
    ['is in trouble', 'SecurityError', /Не успяхме/u],
  ])('does not come from a device that %s', async (_, name, words) => {
    await open();
    device.create.mockImplementationOnce(unwilling(name));
    answer(201, WISH);
    press(ADD);
    expect((await screen.findByRole('alert')).textContent).toMatch(words);
    expect(asked()).toHaveLength(1);
  });

  it.each([
    ['too many of them', [409], new RegExp(`най-много ${String(MOST_PASSKEYS)} ключа`, 'u')],
    ['too many tries', [429], /станаха твърде много/u],
    ['a server in trouble', [500], /Не успяхме/u],
    ['a proof that is not right', [201, 400], /Не успяхме/u],
  ])('is refused after %s', async (_, statuses, words) => {
    await open();
    for (const status of statuses) answer(status, WISH);
    press(ADD);
    expect((await screen.findByRole('alert')).textContent).toMatch(words);
  });

  it.each([[[401]], [[201, 401]]])(
    'waits for a new sign-in if the last one is too long ago by now: %j',
    async (statuses) => {
      await open();
      for (const status of statuses) answer(status, WISH);
      answer(200, account([], { canChangeUntil: null }));
      press(ADD);
      expect(await screen.findByRole('button', { name: 'Влез отново' })).toBeDefined();
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  it('needs a newer browser', async () => {
    vi.stubGlobal('PublicKeyCredential', {});
    await open([PHONE]);
    expect(screen.getByText(/Този браузър не може/u)).toBeDefined();
    expect(screen.queryByRole('button', { name: ADD })).toBeNull();
    // The one on the lost telephone can go away from here too.
    expect(screen.getByRole('button', { name: /^Премахни/u })).toBeDefined();
  });
});

describe('an old passkey', () => {
  const GO = 'Премахни: Safari, iPhone, 1 март 2026 г.';
  const sheet = () => within(screen.getByRole('dialog'));
  const sure = () => {
    fireEvent.click(sheet().getByRole('button', { name: 'Премахни' }));
  };

  it('goes away after a second thought', async () => {
    await open([PHONE, SOMETHING]);
    press(GO);
    expect(sheet().getByText(/Изтрий го и от самото устройство/u)).toBeDefined();
    expect(await accessibilityProblems(screen.getByRole('dialog'))).toEqual([]);
    answer(200);
    answer(200, account([SOMETHING]));
    sure();
    await news(/Ключът е премахнат/u);
    await waitFor(() => {
      expect(rows()).toHaveLength(1);
    });
    expect(asked()).toEqual([`DELETE /api/v1/account/passkeys/${PHONE.id}`, 'GET /api/v1/account']);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement?.contains(screen.getByRole('list'))).toBe(true);
  });

  it('stays when the sheet closes', async () => {
    await open([PHONE]);
    press(GO);
    press('Затвори');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(asked()).toEqual([]);
  });

  it('stays until a new sign-in if the last one is too long ago by now', async () => {
    await open([PHONE]);
    press(GO);
    answer(401);
    answer(200, account([PHONE], { canChangeUntil: null }));
    sure();
    expect(await screen.findByRole('button', { name: 'Влез отново' })).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(rows()).toHaveLength(1);
  });
});
