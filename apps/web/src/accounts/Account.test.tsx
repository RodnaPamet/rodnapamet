// @vitest-environment jsdom
import { LETTER_PAGES } from '@rodnapamet/core/accounts/letters';
import { SLIP_PAGES } from '@rodnapamet/core/consent/slip-message';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { show } from '../../tests/show.tsx';
import { MESSAGES } from '../i18n/messages.ts';
import { addressOf } from '../shell/places.ts';
import { Account } from './Account.tsx';
import type { AccountWay } from './account-ways.ts';

const TOKEN = 'Ab_-'.repeat(16);
const WORDS = 'три сини чаши';
const EMAIL = 'rada@example.com';

const answers = vi.fn<typeof fetch>();
const goTo = { assign: vi.fn(), replace: vi.fn() };

beforeEach(() => {
  localStorage.clear();
  answers.mockReset();
  vi.stubGlobal('fetch', answers);
  goTo.assign.mockReset();
  goTo.replace.mockReset();
  vi.stubGlobal('location', { ...goTo, hash: `#${TOKEN}` });
});

const answer = (status: number, body: object = {}) => {
  answers.mockResolvedValue(Response.json(body, { status }));
};
const refuse = (...fields: string[]) => {
  answer(400, { error: { fields } });
};
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

/** Opens one of the forms, fills it in and sends it. */
function send(way: AccountWay, words: Readonly<Record<string, string>>) {
  show(<Account way={way} />);
  for (const [label, value] of Object.entries(words)) {
    fireEvent.change(field(label), { target: { value } });
  }
  fireEvent.submit(screen.getByRole('form'));
}

const SIGN_IN = { Имейл: EMAIL, 'Тайна дума': WORDS };
const SIGN_UP = { ...SIGN_IN, 'Повтори тайната дума': WORDS };
const NEW_PASSWORD = { 'Тайна дума': WORDS, 'Повтори тайната дума': WORDS };

describe('what goes out', () => {
  const id = expect.stringMatching(/^[\da-f-]{36}$/u) as string;
  it.each<[AccountWay, Record<string, string>, string, object]>([
    ['signIn', SIGN_IN, '/api/v1/sessions', { email: EMAIL, password: WORDS }],
    ['signUp', SIGN_UP, '/api/v1/sign-ups', { id, email: EMAIL, password: WORDS, language: 'bg' }],
    [
      'confirm',
      { 'Тайна дума': WORDS },
      '/api/v1/sign-ups/confirmations',
      { token: TOKEN, password: WORDS },
    ],
    [
      'forgotten',
      { Имейл: EMAIL },
      '/api/v1/password-resets',
      { id, email: EMAIL, language: 'bg' },
    ],
    [
      'newPassword',
      NEW_PASSWORD,
      '/api/v1/password-resets/confirmations',
      { token: TOKEN, password: WORDS },
    ],
    ['stop', {}, '/api/v1/recovery-objections', { token: TOKEN }],
    ['news', { Имейл: EMAIL }, '/api/v1/news-readers', { id, email: EMAIL, language: 'bg' }],
  ])('from %s is what the server needs, and nothing else', async (way, words, to, content) => {
    answer(200);
    send(way, words);
    await screen.findByRole('status');
    expect(answers.mock.calls[0]).toMatchObject([to, { method: 'POST' }]);
    expect(JSON.parse(answers.mock.calls[0]?.[1]?.body as string)).toEqual(content);
  });
});

describe('afterwards', () => {
  it('whoever signed in goes to their profile, and the menu knows them', async () => {
    answer(201);
    send('signIn', SIGN_IN);
    await waitFor(() => {
      expect(goTo.assign).toHaveBeenCalledWith('/moyat-profil');
    });
    expect(localStorage.length).toBe(1);
  });

  it.each([
    ['signed in', 'signIn', SIGN_IN, goTo.assign],
    ['confirmed their address', 'confirm', { 'Тайна дума': WORDS }, goTo.replace],
  ] as const)('whoever %s because of a page comes back to it', async (_, way, words, go) => {
    sessionStorage.setItem('came-from', '/prinos#12');
    answer(201);
    send(way, words);
    await waitFor(() => {
      expect(go).toHaveBeenCalledWith('/prinos#12');
    });
  });

  it('whoever confirmed their address does too, and "back" does not show the used link', async () => {
    answer(201);
    send('confirm', { 'Тайна дума': WORDS });
    await waitFor(() => {
      expect(goTo.replace).toHaveBeenCalledWith('/moyat-profil');
    });
    expect(localStorage.length).toBe(1);
  });

  it('whoever chose a new password signs in with it again', async () => {
    localStorage.setItem('signed-in', 'yes');
    answer(200);
    send('newPassword', NEW_PASSWORD);
    const link = await screen.findByRole('link', { name: 'Влез с нея' });
    expect(link.getAttribute('href')).toBe('/#Login');
    expect(localStorage.length).toBe(0);
    expect(goTo.assign).not.toHaveBeenCalled();
  });

  it.each<[AccountWay, Record<string, string>]>([
    ['signUp', SIGN_UP],
    ['forgotten', { Имейл: EMAIL }],
    ['news', { Имейл: EMAIL }],
  ])('of %s somebody sees where the letter goes, and can correct it', async (way, words) => {
    answer(202);
    send(way, words);
    await screen.findByText(EMAIL);
    expect(screen.queryByRole('form')).toBeNull();
    expect(localStorage.length).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Адресът е грешен' }));
    expect(field('Имейл').value).toBe(EMAIL);
    expect(document.activeElement).toBe(field('Имейл'));
  });
});

describe('mistakes that never leave the browser', () => {
  it('are passwords that differ', () => {
    send('signUp', { ...SIGN_UP, 'Повтори тайната дума': 'три сини чашки' });
    expect(screen.getByText('Двете тайни думи не са еднакви.')).toBeDefined();
    expect(document.activeElement).toBe(field('Повтори тайната дума'));
    expect(answers).not.toHaveBeenCalled();
  });

  it('and a personal number in the address', () => {
    // Has a valid check digit. It would belong to somebody born in 1875.
    send('forgotten', { Имейл: '7523169263@example.com' });
    expect(screen.getByText(/В този адрес има ЕГН/u)).toBeDefined();
    expect(document.activeElement).toBe(field('Имейл'));
    expect(answers).not.toHaveBeenCalled();
  });
});

describe('what the server refuses is explained', () => {
  it.each<[AccountWay, Record<string, string>, string, RegExp]>([
    ['signUp', SIGN_UP, 'body.email', /Провери имейла/u],
    ['signUp', SIGN_UP, 'body.password', /твърде къса или лесна/u],
    ['newPassword', NEW_PASSWORD, 'body.password', /твърде къса или лесна/u],
    ['confirm', { 'Тайна дума': WORDS }, 'body.password', /избра при записването/u],
  ])('of %s beside its field', async (way, words, name, reason) => {
    refuse(name);
    send(way, words);
    await screen.findByText(reason);
    expect(document.activeElement).toBe(field(name === 'body.email' ? 'Имейл' : 'Тайна дума'));
  });

  it.each<[AccountWay, Record<string, string>, number, RegExp]>([
    ['signIn', SIGN_IN, 401, /не са верни/u],
    ['signIn', SIGN_IN, 429, /след час/u],
    ['signIn', SIGN_IN, 500, /dom@rodnapamet\.bg/u],
    ['confirm', { 'Тайна дума': WORDS }, 404, /вече е използвана.*запиши се/u],
    ['newPassword', NEW_PASSWORD, 404, /вече е използвана.*нова връзка/u],
  ])('of %s below the form', async (way, words, status, reason) => {
    answer(status);
    send(way, words);
    expect((await screen.findByRole('alert')).textContent).toMatch(reason);
    expect(field('Тайна дума').value).toBe(WORDS);
    expect(localStorage.length).toBe(0);
  });

  it.each([
    [404, /вече не важи.*dom@rodnapamet\.bg/u],
    [409, /Вече знаем, че не си ти/u],
    [429, /след час/u],
    [500, /Нещо се обърка/u],
  ])('of a change that somebody wants to stop, for the answer %i', async (status, reason) => {
    answer(status);
    send('stop', {});
    expect((await screen.findByRole('alert')).textContent).toMatch(reason);
  });

  it('even if it is about something that no field shows', async () => {
    refuse('body.token');
    send('confirm', { 'Тайна дума': WORDS });
    expect((await screen.findByRole('alert')).textContent).toMatch(/Нещо се обърка/u);
  });
});

it('sends only once while the answer is on its way', async () => {
  let arrive: (response: Response) => void = () => undefined;
  answers.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
  send('forgotten', { Имейл: EMAIL });
  expect(screen.getByRole('button').textContent).toBe('Един момент…');
  fireEvent.submit(screen.getByRole('form'));
  arrive(Response.json({}, { status: 202 }));
  await screen.findByRole('status');
  expect(answers).toHaveBeenCalledTimes(1);
});

describe('the page that stops a change', () => {
  it('does nothing until somebody presses the button, as programs open the links of letters', async () => {
    answer(200);
    vi.stubGlobal('location', { ...goTo, hash: `#${TOKEN}` });
    const { container } = show(<Account way="stop">Някой помоли екипа ни</Account>);
    expect(answers).not.toHaveBeenCalled();
    expect(await accessibilityProblems(container)).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Спри промяната' }));
    expect((await screen.findByRole('status')).textContent).toMatch(
      /Спряхме промяната.*ще изчакаме 7 дни/u,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(answers).toHaveBeenCalledTimes(1);
  });
});

describe('a page for a link from a letter', () => {
  const page = <Account way="confirm">Какво да направиш</Account>;

  it.each(['', '#content', `#${TOKEN}x`])('says so if it is opened with "%s"', (hash) => {
    vi.stubGlobal('location', { ...goTo, hash });
    show(page);
    expect(screen.getByRole('alert').textContent).toMatch(/връзката от писмото/u);
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.queryByText('Какво да направиш')).toBeNull();
  });

  it('opens once the link is followed in the same tab', () => {
    vi.stubGlobal('location', { ...goTo, hash: '' });
    show(page);
    vi.stubGlobal('location', { ...goTo, hash: `#${TOKEN}` });
    fireEvent(window, new HashChangeEvent('hashchange'));
    expect(screen.getByRole('form')).toBeDefined();
    expect(screen.getByText('Какво да направиш')).toBeDefined();
  });

  it('is where the letters lead', () => {
    for (const language of ['bg', 'en'] as const) {
      expect(LETTER_PAGES[language]).toEqual({
        home: addressOf('/', language),
        confirm: addressOf('/potvardi-adresa', language),
        replace: addressOf('/nova-tayna-duma', language),
        stop: addressOf('/spri-promyanata', language),
        forgotten: addressOf('/zabravena-tayna-duma', language),
        join: addressOf('/potvardi-novini', language),
        profile: addressOf('/moyat-profil', language),
        data: addressOf('/moyat-profil/danni', language),
        brought: addressOf('/prinos', language),
        // These two pages come with the next part of the step.
        ...(language === 'bg'
          ? { notifications: '/moyat-profil/izvestiya', stopNotifications: '/spri-izvestiyata' }
          : {
              notifications: '/en/my-profile/notifications',
              stopNotifications: '/en/stop-notifications',
            }),
      });
      expect(SLIP_PAGES[language]).toBe(addressOf('/ottegli-saglasie', language));
    }
  });
});

it('takes no password before the page can send it, and offers another way without scripts', () => {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={MESSAGES.en}>
      <Account way="signIn" />
    </NextIntlClientProvider>,
  );
  expect(html).toContain('<fieldset disabled="">');
  expect(html).toMatch(/<noscript>.*dom@rodnapamet\.bg.*<\/noscript>/u);
});

it('helps programs that keep passwords', () => {
  show(<Account way="signUp" />);
  expect(field('Имейл').autocomplete).toBe('username');
  expect(field('Тайна дума').autocomplete).toBe('new-password');
  expect(field('Тайна дума').minLength).toBe(10);
  // Nobody reads it over a shoulder, and a program may paste it.
  expect(field('Тайна дума').type).toBe('password');
  expect(fireEvent.paste(field('Тайна дума'))).toBe(true);
});

describe('our news without an account', () => {
  const agree = async (status: number) => {
    answer(status);
    show(
      <Account way="confirmNews" also={{ textVersion: 1, language: 'bg' }}>
        Искам новините
      </Account>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Съгласие' }));
    return screen.findByRole(status === 201 ? 'status' : 'alert');
  };

  it('sends which words somebody has agreed to, and does not take them for a member', async () => {
    expect((await agree(201)).textContent).toContain('ще ти пишем');
    expect(answers.mock.calls[0]).toMatchObject(['/api/v1/news-readers/confirmations', {}]);
    expect(JSON.parse(answers.mock.calls[0]?.[1]?.body as string)).toEqual({
      token: TOKEN,
      textVersion: 1,
      language: 'bg',
    });
    expect(localStorage.length).toBe(0);
  });

  it('says where to ask again if the link does not work any more', async () => {
    await agree(404);
    const link = screen.getByRole('link', { name: 'поискай ги отново' });
    expect(link.getAttribute('href')).toBe('/#App');
  });

  it('lets a browser offer the address of its owner', () => {
    show(<Account way="news" />);
    expect(field('Имейл').autocomplete).toBe('email');
  });
});
