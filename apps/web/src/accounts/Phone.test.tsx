// @vitest-environment jsdom
import { CODE_MINUTES } from '@rodnapamet/domain';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { show } from '../../tests/show.tsx';
import { Phone } from './Phone.tsx';

const NUMBER = '088 123 45 67';
const HOW = 'Как става';

const answers = vi.fn<typeof fetch>();
const assign = vi.fn();

beforeEach(() => {
  localStorage.clear();
  answers.mockReset();
  assign.mockReset();
  vi.stubGlobal('fetch', answers);
  vi.stubGlobal('location', { assign });
});

const answer = (status: number, body: object = {}) => {
  answers.mockResolvedValueOnce(Response.json(body, { status }));
};
const sent = () =>
  answers.mock.calls.map(
    ([to, how]) => [to, JSON.parse(how?.body as string) as Record<string, unknown>] as const,
  );
const number = () => screen.getByLabelText<HTMLInputElement>('Мобилен телефон');
const code = () => screen.getByLabelText<HTMLInputElement>('Код от съобщението');
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const say = (field: HTMLInputElement, value: string) => {
  fireEvent.change(field, { target: { value } });
  fireEvent.submit(screen.getByRole('form'));
};

/** Asks for a code, and waits until the page asks for it. */
async function callFor(phone = NUMBER) {
  show(<Phone>{HOW}</Phone>);
  answer(202);
  say(number(), phone);
  await waitFor(code);
}

describe('a number', () => {
  it('is all that the page asks for at first', async () => {
    await callFor();
    expect(sent()).toEqual([
      [
        '/api/v1/phone-codes',
        { id: expect.stringMatching(/^[\da-f-]{36}$/u) as string, phone: NUMBER, language: 'bg' },
      ],
    ]);
  });

  it.each(['7523169263', '02 987 65 43', '+44 7700 900123'])(
    'stays in the browser if no code can go there: %s',
    (phone) => {
      show(<Phone>{HOW}</Phone>);
      say(number(), phone);
      expect(screen.getByText(/не е български мобилен номер/u)).toBeDefined();
      expect(document.activeElement).toBe(number());
      expect(answers).not.toHaveBeenCalled();
    },
  );

  it('can be corrected if the server knows better', async () => {
    show(<Phone>{HOW}</Phone>);
    answer(400, { error: { fields: ['body.phone'] } });
    say(number(), NUMBER);
    await screen.findByText(/не е български мобилен номер/u);
    expect(number().value).toBe(NUMBER);
    answer(202);
    say(number(), '0887654321');
    await waitFor(code);
  });

  it.each([
    [429, /твърде много.*dom@rodnapamet\.bg/u],
    [500, /Нещо се обърка/u],
  ])('that gets no code is still there: %i', async (status, reason) => {
    show(<Phone>{HOW}</Phone>);
    answer(status);
    say(number(), NUMBER);
    expect((await screen.findByRole('alert')).textContent).toMatch(reason);
    expect(number().value).toBe(NUMBER);
  });
});

describe('while a code is on its way', () => {
  it('the page asks for it and says where it went', async () => {
    await callFor();
    const [note] = code().getAttribute('aria-describedby')?.split(' ') ?? [];
    expect(document.querySelector(`[id="${note}"]`)?.textContent).toBe(
      `Кодът важи ${CODE_MINUTES} минути и пътува към ${NUMBER.replaceAll(' ', '\u00A0')}`,
    );
    expect(document.activeElement).toBe(code());
    expect(screen.queryByText(HOW)).toBeNull();
    // Telephones fill it in from the message, and show digits to type.
    expect(code().autocomplete).toBe('one-time-code');
    expect(code().inputMode).toBe('numeric');
  });

  it('another one can be sent, and only that one counts', async () => {
    await callFor();
    answer(202);
    press('Изпрати ми нов код');
    await screen.findByText(/Изпратихме ти нов код/u);
    expect(document.activeElement).toBe(code());
    answer(201);
    say(code(), '012345');
    await waitFor(() => {
      expect(assign).toHaveBeenCalled();
    });
    const ids = sent().map(([, { id }]) => (id as string).length > 0 && (id as string));
    expect(ids[0]).not.toBe(ids[1]);
    expect(ids[2]).toBe(ids[1]);
  });

  it('is the same request if only the answer was lost', async () => {
    await callFor();
    answers.mockRejectedValueOnce(new Error('No signal'));
    press('Изпрати ми нов код');
    await screen.findByRole('alert');
    answer(202);
    press('Изпрати ми нов код');
    await screen.findByText(/Изпратихме ти нов код/u);
    const [, second, third] = sent();
    expect(third).toEqual(second);
  });

  it('the number can be corrected', async () => {
    await callFor();
    press('Номерът е грешен');
    expect(number().value).toBe(NUMBER);
    expect(document.activeElement).toBe(number());
    expect(screen.getByText(HOW)).toBeDefined();
  });
});

describe('a code', () => {
  it('leads back to the page that asked for it', async () => {
    await callFor();
    sessionStorage.setItem('came-from', '/prinos#12');
    answer(201);
    say(code(), '012345');
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith('/prinos#12');
    });
  });

  it('signs in and opens the profile, and the menu knows it', async () => {
    await callFor();
    answer(201);
    say(code(), '012 345');
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith('/moyat-profil');
    });
    const [[, { id }], enter] = sent() as [[string, { id: string }], unknown];
    expect(enter).toEqual(['/api/v1/phone-codes/confirmations', { id, code: '012 345' }]);
    expect(screen.getByRole('status').textContent).toMatch(/Готово/u);
    expect(localStorage.length).toBe(1);
  });

  it('that is wrong is explained beside its field', async () => {
    await callFor();
    answer(400, { error: { fields: ['body.code'] } });
    say(code(), '012345');
    await screen.findByText(/Кодът не е верен/u);
    expect(document.activeElement).toBe(code());
    expect(code().value).toBe('012345');
    expect(localStorage.length).toBe(0);
  });

  it.each([
    [404, {}, /Поискай нов/u],
    [429, {}, /твърде много/u],
    [400, { error: { fields: ['body.id'] } }, /Нещо се обърка/u],
  ])('that can not be used is explained below the field: %i', async (status, body, reason) => {
    await callFor();
    answer(status, body);
    say(code(), '012345');
    expect((await screen.findByRole('alert')).textContent).toMatch(reason);
    expect(assign).not.toHaveBeenCalled();
  });
});

describe('a number that may have gone to somebody else', () => {
  const WHOSE = { error: { fields: ['body.isMine'] } };
  const MINE = 'Да, моят е';
  const OTHER = 'Не, искам нов профил';
  /** Types the code, and waits for the question. */
  const beAsked = async () => {
    await callFor();
    answer(400, WHOSE);
    say(code(), '012345');
    return screen.findByText(/Твой ли е този профил/u);
  };
  const answersGiven = () =>
    sent()
      .slice(1)
      .map(([, { isMine }]) => isMine);

  it('is asked about, and nothing is answered by pressing the same key again', async () => {
    const question = await beAsked();
    expect(document.activeElement?.contains(question)).toBe(true);
    expect(document.activeElement?.tagName).toBe('DIV');
    expect(await accessibilityProblems(document.body)).toEqual([]);

    answer(400, WHOSE);
    fireEvent.submit(screen.getByRole('form'));
    await waitFor(() => {
      expect(answersGiven()).toEqual([undefined, undefined]);
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    [MINE, true],
    [OTHER, false],
  ])('leads to a profile after the answer "%s"', async (name, isMine) => {
    await beAsked();
    answer(201);
    press(name);
    expect(screen.getAllByRole('button').map((each) => each.textContent)).toContain('Един момент…');
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith('/moyat-profil');
    });
    expect(sent().at(-1)?.[1]).toMatchObject({ code: '012345', isMine });
  });

  it('is confirmed after signing in with the address of the profile', async () => {
    await beAsked();
    answer(401);
    press(MINE);
    expect((await screen.findByRole('alert')).textContent).toMatch(/Този профил има и имейл/u);
    expect(screen.getAllByRole('link').at(-1)?.getAttribute('href')).toBe('/#Login');
    expect(screen.getByRole('button', { name: OTHER })).toBeDefined();
  });

  it('needs the name in the profile, if there is no address to sign in with', async () => {
    const NAME = { error: { fields: ['body.name'] } };
    await beAsked();
    answer(400, NAME);
    press(MINE);
    const name = await screen.findByRole<HTMLInputElement>('textbox', {
      name: 'С кое име е този профил?',
    });
    expect(document.activeElement).toBe(name);
    expect(name.getAttribute('aria-invalid')).not.toBe('true');
    expect(screen.queryByRole('button', { name: OTHER })).toBeNull();
    expect(await accessibilityProblems(document.body)).toEqual([]);

    answer(400, NAME);
    say(name, 'Ани');
    await screen.findByText(/Профилът е с друго име.*dom@/u);
    expect(document.activeElement).toBe(name);

    answer(201);
    say(name, 'Ана Петрова');
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith('/moyat-profil');
    });
    expect(sent().slice(2)).toMatchObject([
      [expect.anything(), { code: '012345', isMine: true }],
      [expect.anything(), { code: '012345', isMine: true, name: 'Ани' }],
      [expect.anything(), { code: '012345', isMine: true, name: 'Ана Петрова' }],
    ]);
  });

  it('needs our team if nobody could come into the old profile without it', async () => {
    await beAsked();
    answer(400, WHOSE);
    press(OTHER);
    expect((await screen.findByRole('alert')).textContent).toMatch(/Пиши ни на dom@/u);
  });

  it('can be asked about with a wrong code or a new one too', async () => {
    await beAsked();
    answer(400, { error: { fields: ['body.code'] } });
    press(OTHER);
    await screen.findByText(/Кодът не е верен/u);
    expect(screen.queryByRole('alert')).toBeNull();

    answer(202);
    press('Изпрати ми нов код');
    await screen.findByText(/Изпратихме ти нов код/u);
    expect(screen.queryByText(/Твой ли е/u)).toBeNull();
  });
});

it('does one thing at a time', async () => {
  await callFor();
  let arrive: (response: Response) => void = () => undefined;
  answers.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
  say(code(), '012345');
  expect(screen.getByRole('button', { name: 'Един момент…' })).toBeDefined();
  fireEvent.submit(screen.getByRole('form'));
  press('Изпрати ми нов код');
  press('Номерът е грешен');
  expect(code().value).toBe('012345');
  arrive(Response.json({}, { status: 201 }));
  await screen.findByText(/Готово/u);
  expect(answers).toHaveBeenCalledTimes(2);
});
