// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as profile from '../../app/[locale]/moyat-profil/page.tsx';
import { show } from '../../tests/show.tsx';
import { Devices } from './Devices.tsx';

const answers = vi.fn<typeof fetch>();
const replace = vi.fn();

beforeEach(() => {
  localStorage.clear();
  answers.mockReset();
  replace.mockReset();
  vi.stubGlobal('fetch', answers);
  vi.stubGlobal('location', { replace });
});

const session = (id: string, device: string, isCurrent = false) => ({
  id,
  kind: 'web',
  device,
  isCurrent,
  createdAt: '2026-03-01T10:00:00.000Z',
  lastUsedAt: '2026-05-24T10:00:00.000Z',
});
const OPEN = [
  session('1', 'Firefox, Windows', true),
  session('2', 'Safari, iPhone'),
  session('3', ''),
];

const answer = (status: number, body: object = {}) =>
  answers.mockResolvedValueOnce(Response.json(body, { status }));

/** The page as a member sees it, once their devices are there. */
async function open(...sessions: object[]) {
  answer(200, { sessions });
  show(<profile.default />);
  await screen.findByText('Firefox, Windows');
}
const press = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const devices = () =>
  screen.getAllByRole('listitem').map((row) => row.querySelector('b')?.textContent);
/** Method and address of the latest request. */
const asked = () => {
  const [to, about] = answers.mock.lastCall ?? [];
  return `${about?.method ?? ''} ${to as string}`;
};
const news = (words: string) =>
  waitFor(() => {
    expect(screen.getAllByRole('status').map((place) => place.textContent)).toContain(words);
  });

describe('the list', () => {
  it('names every device, and says which one this is', async () => {
    await open(...OPEN);
    expect(asked()).toBe('GET /api/v1/sessions');
    expect(devices()).toEqual(['Firefox, Windows', 'Safari, iPhone', 'Непознато устройство']);
    const [here, telephone] = screen.getAllByRole('listitem');
    expect(here?.textContent).toContain('Това устройство');
    expect(telephone?.textContent).toContain('Последно използвано на 24 май 2026');
  });

  it('offers to end the others only if there are any', async () => {
    await open(session('1', 'Firefox, Windows', true));
    expect(screen.queryByRole('button', { name: /всички други/u })).toBeNull();
  });

  it('lets the menu know who is here', async () => {
    await open(...OPEN);
    expect(localStorage.length).toBe(1);
  });
});

describe('ending', () => {
  it.each([200, 404])('one device ends only that one (%i)', async (status) => {
    await open(...OPEN);
    answer(status);
    press('Затвори: Safari, iPhone');
    await news('Готово. Там профилът ти вече не е отворен.');
    expect(asked()).toBe('DELETE /api/v1/sessions/2');
    expect(devices()).toEqual(['Firefox, Windows', 'Непознато устройство']);
    // The pressed button is gone, and the focus did not get lost with it.
    expect(document.activeElement).not.toBe(document.body);
  });

  it('all others leaves this one', async () => {
    await open(...OPEN);
    answer(200);
    press('Затвори на всички други устройства');
    await news('Готово. Там профилът ти вече не е отворен.');
    expect(asked()).toBe('DELETE /api/v1/sessions');
    expect(devices()).toEqual(['Firefox, Windows']);
  });

  it('this one leads home', async () => {
    await open(...OPEN);
    answer(200);
    const main = within(screen.getByRole('main'));
    fireEvent.click(main.getByRole('button', { name: 'Изход' }));
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith('/');
    });
    expect(asked()).toBe('DELETE /api/v1/sessions/current');
    expect(localStorage.length).toBe(0);
  });

  it.each(['Затвори: Safari, iPhone', 'Затвори на всички други устройства'])(
    'that fails changes nothing, and says so: %s',
    async (button) => {
      await open(...OPEN);
      answer(500);
      press(button);
      await news('Не успяхме. Опитай пак.');
      expect(devices()).toHaveLength(3);
    },
  );
});

describe('whoever is not signed in', () => {
  it('is led to the way in, and the menu forgets them', async () => {
    localStorage.setItem('signed-in', 'yes');
    answer(401);
    show(<profile.default />, 'en');
    await screen.findByText('You are not signed in with this browser.');
    expect(screen.queryByText(/glad to have you/u)).toBeNull();
    const [link] = screen.getAllByRole('link', { name: 'Sign in' });
    expect(link?.getAttribute('href')).toBe('/en#Login');
    expect(localStorage.length).toBe(0);
  });

  it('also if it turns out later', async () => {
    await open(...OPEN);
    answer(401);
    press('Затвори: Safari, iPhone');
    await screen.findByText('В този браузър профилът ти не е отворен.');
    expect(localStorage.length).toBe(0);
  });
});

it('tries again when it is asked to', async () => {
  answer(500);
  show(<profile.default />);
  await screen.findByText('Не успяхме да намерим устройствата ти.');
  answer(200, { sessions: OPEN });
  press('Опитай пак');
  await screen.findByText('Firefox, Windows');
});

it('forgets the answer if the page has gone', async () => {
  let arrive: (response: Response) => void = () => undefined;
  answers.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
  const { unmount } = show(<profile.default />);
  unmount();
  arrive(Response.json({ sessions: OPEN }));
  await new Promise((resolve) => setTimeout(resolve));
  expect(localStorage.length).toBe(0);
});

it('speaks of no devices until the page can ask', () => {
  const texts = {} as Parameters<typeof Devices>[0]['texts'];
  const paths = { all: '', one: '', current: '' };
  const html = renderToStaticMarkup(
    <Devices paths={paths} home="/" language="bg" texts={texts}>
      Здравей!
    </Devices>,
  );
  expect(html).toBe('Здравей!');
});
