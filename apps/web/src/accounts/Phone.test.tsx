// @vitest-environment jsdom
import { CODE_MINUTES } from '@rodnapamet/domain';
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
  answers.mock.calls.map(([to, how]) => [to, JSON.parse(how?.body as string)] as const);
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
