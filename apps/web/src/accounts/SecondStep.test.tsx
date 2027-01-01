// @vitest-environment jsdom
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { focusWhen } from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import { Account } from './Account.tsx';
import { Arrival } from './Arrival.tsx';
import { Phone } from './Phone.tsx';

const HALF = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b';
const LETTER = { id: '0197a3c4-5b6d-7e8f-9a0b-000000000000', email: 'rada@example.com' };
const APP = 'Цифри от приложението';
const PAPER = 'Резервен код';

const answers = vi.fn<typeof fetch>();
const goTo = { assign: vi.fn(), replace: vi.fn() };

beforeEach(() => {
  localStorage.clear();
  answers.mockReset();
  goTo.assign.mockReset();
  goTo.replace.mockReset();
  vi.stubGlobal('fetch', answers);
  vi.stubGlobal('history', { replaceState: vi.fn() });
  vi.stubGlobal('location', { ...goTo, hash: '#code=1&state=2', pathname: '/vhod-s-profil' });
});

const answer = (status: number, body: object = {}) => {
  answers.mockResolvedValueOnce(Response.json(body, { status }));
};
const askForMore = () => {
  answer(401, { error: { code: 'second_step', secondStep: { id: HALF } } });
};
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const say = (label: string, value: string) => {
  fireEvent.change(field(label), { target: { value } });
  fireEvent.submit(screen.getByRole('form'));
};
const press = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const lastSent = () => {
  const [to, how] = answers.mock.lastCall ?? [];
  return [to, JSON.parse(how?.body as string) as object];
};
const whenAsked = () =>
  waitFor(() => {
    expect(document.activeElement).toBe(field(APP));
  });

const byPassword = async () => {
  show(<Account way="signIn" />);
  fireEvent.change(field('Имейл'), { target: { value: 'rada@example.com' } });
  askForMore();
  say('Тайна дума', 'три сини чаши');
  await whenAsked();
};
const byPhone = async () => {
  show(<Phone>Как става</Phone>);
  answer(202);
  say('Мобилен телефон', '088 123 45 67');
  await waitFor(() => field('Код от съобщението'));
  askForMore();
  say('Код от съобщението', '012345');
  await whenAsked();
};
const byProvider = async () => {
  askForMore();
  show(<Arrival />);
  await whenAsked();
};
const byLetter = async () => {
  answer(200, { letter: LETTER });
  show(<Arrival />);
  await waitFor(() => field('Код от писмото'));
  askForMore();
  say('Код от писмото', '012345');
  await whenAsked();
};

describe.each([
  ['a password', byPassword, goTo.assign],
  ['a telephone', byPhone, goTo.assign],
  ['Google or Apple', byProvider, goTo.replace],
  ['a code from a letter', byLetter, goTo.replace],
])('after %s', (_, begin, go) => {
  it('the figures from the app lead into the profile', async () => {
    await begin();
    expect([field(APP).inputMode, field(APP).autocomplete]).toEqual(['numeric', 'one-time-code']);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(localStorage.length).toBe(0);
    answer(201);
    say(APP, '123 456');
    await waitFor(() => {
      expect(go).toHaveBeenCalledWith('/moyat-profil');
    });
    expect(lastSent()).toEqual(['/api/v1/sessions/second-steps', { id: HALF, code: '123 456' }]);
    expect(screen.getByRole('status').textContent).toMatch(/Готово/u);
    expect(localStorage.length).toBe(1);
  });

  it('they lead back to the page that asked for it', async () => {
    await begin();
    sessionStorage.setItem('came-from', '/prinos#12');
    answer(201);
    say(APP, '123456');
    await waitFor(() => {
      expect(go).toHaveBeenCalledWith('/prinos#12');
    });
  });
});

describe('the second step', () => {
  it('has no obstacles', async () => {
    const focused = focusWhen(() => screen.queryByLabelText(APP));
    await byPassword();
    expect(await focused).toBe(field(APP));
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('can be taken with a code from paper, whose letters no keyboard hides', async () => {
    await byPassword();
    press('Влез с резервен код');
    expect(document.activeElement).toBe(field(PAPER));
    expect(field(PAPER).inputMode).toBe('');
    answer(400, { error: { fields: ['body.code'] } });
    say(PAPER, 'АВСЕ-2345');
    await screen.findByText(/Кодът не е верен/u);
    expect(document.activeElement).toBe(field(PAPER));
    answer(201);
    say(PAPER, 'АВСЕ-2346');
    await waitFor(() => {
      expect(goTo.assign).toHaveBeenCalled();
    });
    expect(lastSent()[1]).toEqual({ id: HALF, code: 'АВСЕ-2346' });
  });

  it('forgets what was wrong when somebody turns to the other code', async () => {
    await byPassword();
    answer(400, { error: { fields: ['body.code'] } });
    say(APP, '123456');
    await screen.findByText(/Кодът не е верен/u);
    press('Влез с резервен код');
    expect(field(PAPER).value).toBe('');
    expect(field(PAPER).getAttribute('aria-invalid')).toBeNull();
    press('Влез с приложението');
    expect(document.activeElement).toBe(field(APP));
  });

  it.each([
    [404, /не стигна до края/u],
    [429, /резервен код/u],
    [401, /Нещо се обърка/u],
    [409, /Нещо се обърка/u],
    [503, /Нещо се обърка/u],
  ])('says what to do when it is refused: %i', async (status, reason) => {
    await byPassword();
    answer(status);
    say(APP, '123456');
    expect((await screen.findByRole('alert')).textContent).toMatch(reason);
    expect(goTo.assign).not.toHaveBeenCalled();
  });

  it('is asked once at a time', async () => {
    await byPassword();
    answers.mockReturnValueOnce(new Promise(() => undefined));
    const before = answers.mock.calls.length;
    say(APP, '123456');
    fireEvent.submit(screen.getByRole('form'));
    press('Влез с резервен код');
    expect(answers).toHaveBeenCalledTimes(before + 1);
    expect(screen.getByRole('button', { name: 'Един момент…' })).toBeDefined();
    expect(field(APP)).toBeDefined();
  });

  it.each([
    ['the password', byPassword, 'Имейл', 'rada@example.com'],
    ['the number', byPhone, 'Мобилен телефон', '088 123 45 67'],
  ])('leads back to %s', async (_, begin, label, value) => {
    await begin();
    press('Започни отначало');
    expect(document.activeElement).toBe(field(label));
    expect(field(label).value).toBe(value);
    expect(screen.getByRole('button', { name: 'Напред' })).toBeDefined();
  });

  it('leads from Google or Apple to all ways in', async () => {
    await byProvider();
    press('Започни отначало');
    expect(goTo.assign).toHaveBeenCalledWith('/#Login');
  });
});
