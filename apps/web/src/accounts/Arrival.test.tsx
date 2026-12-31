// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { show } from '../../tests/show.tsx';
import { Arrival } from './Arrival.tsx';

const VISIT = { code: '4/0A b+c', state: `google.bg.${'A_-'.repeat(14)}A` };
const LETTER = { id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b', email: 'rada@example.com' };

const answers = vi.fn<typeof fetch>();
const replace = vi.fn();
const replaceState = vi.fn();

const comeWith = (brought: object) => {
  const hash = `#${new URLSearchParams({ ...brought }).toString()}`;
  vi.stubGlobal('location', { replace, hash, pathname: '/vhod-s-profil' });
};

beforeEach(() => {
  localStorage.clear();
  answers.mockReset();
  replace.mockReset();
  replaceState.mockReset();
  vi.stubGlobal('fetch', answers);
  vi.stubGlobal('history', { replaceState });
  comeWith(VISIT);
});

const answer = (status: number, body: object = {}) => {
  answers.mockResolvedValueOnce(Response.json(body, { status }));
};
const sent = () =>
  answers.mock.calls.map(([to, how]) => [to, JSON.parse(how?.body as string)] as const);
const code = () => screen.getByLabelText<HTMLInputElement>('Код от писмото');
const say = (value: string) => {
  fireEvent.change(code(), { target: { value } });
  fireEvent.submit(screen.getByRole('form'));
};

/** Comes from a mailbox that Google does not run, and waits until the page asks for a code. */
async function comeForCode() {
  answer(200, { letter: LETTER });
  show(<Arrival />);
  await waitFor(code);
}

describe('whoever comes back from Google or Apple', () => {
  it('is on the page again because of which they went to sign in', async () => {
    sessionStorage.setItem('came-from', '/prinos#12');
    answer(200, { letter: null });
    show(<Arrival />);
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith('/prinos#12');
    });
  });

  it('waits a moment and is in their profile, and "back" does not lead here', async () => {
    answer(200, { letter: null });
    show(<Arrival />);
    expect(screen.getByRole('status').textContent).toBe('Един момент…');
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith('/moyat-profil');
    });
    expect(sent()).toEqual([['/api/v1/provider-visits/confirmations', VISIT]]);
    expect(screen.getByRole('status').textContent).toMatch(/Готово/u);
    expect(localStorage.length).toBe(1);
  });

  it('leaves nothing in the address that somebody could copy', async () => {
    await comeForCode();
    expect(replaceState).toHaveBeenCalledWith(null, '', '/vhod-s-profil');
  });

  it('comes back only once, even if the page is put together twice', async () => {
    answer(200, { letter: LETTER });
    show(
      <StrictMode>
        <Arrival />
      </StrictMode>,
    );
    await waitFor(code);
    expect(answers).toHaveBeenCalledTimes(1);
  });

  it.each([{}, { code: '1' }, { state: VISIT.state }])(
    'can start again if the visit was broken off: %o',
    async (brought) => {
      comeWith(brought);
      show(<Arrival />);
      expect((await screen.findByRole('alert')).textContent).toMatch(/не стигна до края/u);
      const door = screen.getByRole('link', { name: 'Вход' });
      expect(door.getAttribute('href')).toBe('/#Login');
      expect(answers).not.toHaveBeenCalled();
    },
  );

  it.each([
    [404, {}, /Започни отново/u],
    [400, { error: { fields: ['body.state'] } }, /Започни отново/u],
    [503, {}, /Започни отново/u],
    [429, {}, /след час/u],
  ])('learns what to do if we can not let them in: %i', async (status, body, reason) => {
    answer(status, body);
    show(<Arrival />);
    expect((await screen.findByRole('alert')).textContent).toMatch(reason);
    expect(screen.queryByRole('form')).toBeNull();
    expect(localStorage.length).toBe(0);
  });
});

describe('a code from a letter', () => {
  it('is asked for with the address to which it went', async () => {
    await comeForCode();
    const [note] = code().getAttribute('aria-describedby')?.split(' ') ?? [];
    expect(document.querySelector(`[id="${note}"]`)?.textContent).toMatch(
      /към rada@example\.com$/u,
    );
    expect(document.activeElement).toBe(code());
    expect([code().autocomplete, code().inputMode]).toEqual(['one-time-code', 'numeric']);
    expect(localStorage.length).toBe(0);
  });

  it('signs in and opens the profile', async () => {
    await comeForCode();
    answer(201);
    say('012 345');
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith('/moyat-profil');
    });
    expect(sent()[1]).toEqual([
      '/api/v1/provider-visits/codes',
      { id: LETTER.id, code: '012 345' },
    ]);
    expect(localStorage.length).toBe(1);
  });

  it('that is wrong is explained beside its field', async () => {
    await comeForCode();
    answer(400, { error: { fields: ['body.code'] } });
    say('012345');
    await screen.findByText(/Кодът не е верен/u);
    expect(document.activeElement).toBe(code());
    expect(replace).not.toHaveBeenCalled();
  });

  it.each([
    [404, {}, /Започни отново/u],
    [429, {}, /след час/u],
    [500, {}, /Нещо се обърка/u],
    [400, { error: { fields: ['body.id'] } }, /Нещо се обърка/u],
  ])('that can not be used is explained below the field: %i', async (status, body, reason) => {
    await comeForCode();
    answer(status, body);
    say('012345');
    expect((await screen.findByRole('alert')).textContent).toMatch(reason);
    expect(code().value).toBe('012345');
  });

  it('goes out once while the answer is on its way', async () => {
    await comeForCode();
    let arrive: (response: Response) => void = () => undefined;
    answers.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    say('012345');
    expect(screen.getByRole('button', { name: 'Един момент…' })).toBeDefined();
    fireEvent.submit(screen.getByRole('form'));
    arrive(Response.json({}, { status: 201 }));
    await screen.findByText(/Готово/u);
    expect(answers).toHaveBeenCalledTimes(2);
  });
});
