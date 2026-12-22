// @vitest-environment jsdom
import { CONTACT_LIMITS, type ContactMessage } from '@rodnapamet/contracts';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ContactForm } from './ContactForm.tsx';

const form = (
  <ContactForm
    to="/api/messages"
    language="bg"
    limits={CONTACT_LIMITS}
    texts={{
      title: 'Пиши ни',
      name: 'Име',
      email: 'Имейл',
      text: 'Съобщение',
      textHint: 'Без ЕГН',
      trap: 'Остави празно',
      submit: 'Изпрати',
      sending: 'Изпращаме',
      sent: 'Получихме го',
      tooMany: 'Твърде много',
      failed: 'Не тръгна',
      wrong: { name: 'Лошо име', email: 'Лош имейл', text: 'Лош текст', egn: 'Махни ЕГН' },
    }}
  />
);

const answers = vi.fn<typeof fetch>();
const write = (field: string, value: string) => {
  fireEvent.change(screen.getByLabelText(field), { target: { value } });
};
const send = () => fireEvent.submit(screen.getByRole('form', { name: 'Пиши ни' }));
/** What went out, one entry for each try. */
const sent = () =>
  answers.mock.calls.map(([, about]) => JSON.parse(about?.body as string) as ContactMessage);

beforeEach(() => {
  answers.mockReset();
  vi.stubGlobal('fetch', answers);
});

function fill() {
  render(form);
  write('Име', 'Рада');
  write('Имейл', 'rada@example.com');
  write('Съобщение', 'Здравейте!');
}

describe('a message', () => {
  it('goes to our own address, and whoever wrote it is thanked', async () => {
    answers.mockResolvedValue(Response.json({ id: '' }, { status: 202 }));
    fill();
    send();
    const thanks = await screen.findByText('Получихме го');
    expect(document.activeElement?.contains(thanks)).toBe(true);
    expect(screen.queryByRole('form')).toBeNull();
    expect(answers.mock.calls[0]).toMatchObject([
      '/api/messages',
      { method: 'POST', headers: { 'content-type': 'application/json' } },
    ]);
    expect(sent()).toEqual([
      {
        id: expect.stringMatching(/^[\da-f-]{36}$/u) as string,
        name: 'Рада',
        email: 'rada@example.com',
        text: 'Здравейте!',
        language: 'bg',
      },
    ]);
  });

  it('goes only once while it is on its way', async () => {
    let arrive: (response: Response) => void = () => undefined;
    answers.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    fill();
    send();
    expect(screen.getByRole('button').textContent).toBe('Изпращаме');
    send();
    arrive(Response.json({ id: '' }, { status: 202 }));
    await screen.findByText('Получихме го');
    expect(answers).toHaveBeenCalledTimes(1);
  });

  it('is known again when it is sent once more, and is another one after a change', async () => {
    answers.mockRejectedValue(new TypeError('offline'));
    fill();
    for (const [tries, text] of ['Здравейте!', 'Здравейте!', 'Нещо друго'].entries()) {
      write('Съобщение', text);
      send();
      await waitFor(() => {
        expect(answers).toHaveBeenCalledTimes(tries + 1);
      });
      await screen.findByRole('alert');
    }
    const [first, again, changed] = sent().map(({ id }) => id);
    expect(again).toBe(first);
    expect(changed).not.toBe(first);
    expect(screen.getByLabelText<HTMLTextAreaElement>('Съобщение').value).toBe('Нещо друго');
  });
});

describe('a message that we did not get stays in the fields', () => {
  it.each([
    ['too many came', 'Твърде много', Response.json({}, { status: 429 })],
    [
      'something broke',
      'Не тръгна',
      Response.json({ error: { code: 'internal' } }, { status: 500 }),
    ],
    ['another server answered', 'Не тръгна', new Response('<html>', { status: 502 })],
    ['nobody says what is wrong', 'Не тръгна', Response.json({}, { status: 400 })],
  ])('when %s', async (_, words, response) => {
    answers.mockResolvedValue(response);
    fill();
    send();
    expect((await screen.findByRole('alert')).textContent).toBe(words);
    expect(screen.getByLabelText<HTMLInputElement>('Име').value).toBe('Рада');
    expect(screen.getByRole('button').textContent).toBe('Изпрати');
  });
});

describe('mistakes', () => {
  it('that the server finds are explained beside their field', async () => {
    answers.mockResolvedValue(
      Response.json({ error: { fields: ['body.text', 'body.email'] } }, { status: 400 }),
    );
    fill();
    send();
    await screen.findByText('Лош имейл');
    expect(screen.getByText('Лош текст')).toBeDefined();
    expect(screen.queryByText('Лошо име')).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText('Имейл'));
  });

  it('that the server finds get the focus together with their explanation', async () => {
    answers.mockResolvedValue(
      Response.json({ error: { fields: ['body.email'] } }, { status: 400 }),
    );
    fill();
    const focused = new Promise((resolve) => {
      new MutationObserver(() => {
        if (screen.queryByText('Лош имейл')) resolve(document.activeElement);
      }).observe(document.body, { childList: true, characterData: true, subtree: true });
    });
    send();

    const field = await focused;
    expect(field).toBe(screen.getByLabelText('Имейл'));
  });

  it('a personal number does not leave the browser', async () => {
    fill();
    // Has a valid check digit. It would belong to somebody born in 1875.
    write('Съобщение', 'Моят номер е 7523169263.');
    send();
    await screen.findByText('Махни ЕГН');
    expect(document.activeElement).toBe(screen.getByLabelText('Съобщение'));
    expect(answers).not.toHaveBeenCalled();
  });
});

it('whatever fills in the field that nobody sees sends nothing, and is not told that it did', () => {
  fill();
  write('Остави празно', 'https://example.com');
  send();
  expect(screen.getByRole('alert').textContent).toBe('Не тръгна');
  expect(answers).not.toHaveBeenCalled();
});

it('nothing can be written before the page can send it', async () => {
  expect(renderToStaticMarkup(form)).toContain('<fieldset disabled="">');
  render(form);
  await waitFor(() => {
    expect(screen.getByLabelText('Име').matches(':disabled')).toBe(false);
  });
});
