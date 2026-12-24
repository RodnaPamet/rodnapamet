// @vitest-environment jsdom
import { REQUEST_PAGES } from '@rodnapamet/core/data-requests/letters';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ConfirmPage from '../../app/[locale]/potvardi-iskane/page.tsx';
import RequestPage from '../../app/[locale]/lichni-danni/iskane/page.tsx';
import { show } from '../../tests/show.tsx';
import { addressOf } from '../shell/places.ts';

const answers = vi.fn<typeof fetch>();
const main = (): HTMLElement => screen.getByRole('main');
const say = (field: RegExp | string, value: string) => {
  fireEvent.change(screen.getByLabelText(field), { target: { value } });
};
/** What went out, one entry for each try. */
const sent = () =>
  answers.mock.calls.map(([to, about]) => [
    to,
    JSON.parse(about?.body as string) as Record<string, string>,
  ]);

beforeEach(() => {
  answers.mockReset();
  vi.stubGlobal('fetch', answers);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  location.hash = '';
});

describe('a request about data', () => {
  const send = () => fireEvent.submit(screen.getByRole('form', { name: 'Искане за лични данни' }));
  const fill = () => {
    show(<RequestPage />);
    say('Име', 'Рада');
    say('Имейл', 'rada@example.com');
    say('Подробности', 'Снимка от Боженци');
  };

  it('about oneself says so, and tells that a letter is on its way', async () => {
    answers.mockResolvedValue(Response.json({ id: '' }, { status: 202 }));
    fill();
    say('Какво искаш', 'deletion');
    send();
    const thanks = await screen.findByText(/Изпратихме ти писмо/u);
    expect(document.activeElement?.contains(thanks)).toBe(true);
    expect(sent()).toEqual([
      [
        '/api/v1/data-requests',
        {
          id: expect.stringMatching(/^[\da-f-]{36}$/u) as string,
          name: 'Рада',
          email: 'rada@example.com',
          subject: 'self',
          wish: 'deletion',
          details: 'Снимка от Боженци',
          language: 'bg',
        },
      ],
    ]);
  });

  it('about somebody else asks for a name, and drops it when it is not needed', async () => {
    answers.mockResolvedValue(Response.json({}, { status: 500 }));
    fill();
    expect(screen.queryByLabelText('Име на този човек')).toBeNull();
    say('За кого се отнася', 'deceased');
    say('Име на този човек', 'Иван Петров');
    send();
    await screen.findByText(/Искането не тръгна/u);
    say('За кого се отнася', 'self');
    send();
    await waitFor(() => {
      expect(answers).toHaveBeenCalledTimes(2);
    });
    const [first, second] = sent().map(([, words]) => words);
    expect(first).toMatchObject({ subject: 'deceased', personName: 'Иван Петров' });
    expect(second).not.toHaveProperty('personName');
  });

  it.each([
    ['Име на този човек', 'personName', 'Напиши само име'],
    ['Подробности', 'details', 'Провери подробностите'],
  ])('explains a mistake in "%s" beside it', async (label, name, words) => {
    answers.mockResolvedValue(
      Response.json({ error: { fields: [`body.${name}`] } }, { status: 400 }),
    );
    fill();
    say('За кого се отнася', 'represented');
    say('Име на този човек', 'Иван Петров');
    send();
    const field = screen.getByLabelText(label);
    await screen.findByText(new RegExp(words, 'u'));
    expect(document.activeElement).toBe(field);
  });

  it('with a personal number in the name of the other person does not leave the browser', () => {
    fill();
    say('За кого се отнася', 'deceased');
    say('Име на този човек', 'Иван 7523169263');
    send();
    expect(document.activeElement).toBe(screen.getByLabelText('Име на този човек'));
    expect(answers).not.toHaveBeenCalled();
  });
});

describe('the page that confirms a request', () => {
  const TOKEN = 'a'.repeat(64);
  const press = () => fireEvent.click(screen.getByRole('button', { name: 'Потвърди' }));

  it('is where the letter leads', () => {
    for (const language of ['bg', 'en'] as const) {
      expect(REQUEST_PAGES[language]).toBe(addressOf('/potvardi-iskane', language));
    }
  });

  it('hands the request over once, and says its number and the last day for an answer', async () => {
    location.hash = TOKEN;
    let arrive: (response: Response) => void = () => undefined;
    answers.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    show(<ConfirmPage />);
    press();
    fireEvent.submit(screen.getByRole('form', { name: 'Потвърди искането си' }));
    arrive(Response.json({ number: '3F2A-91BC', answerBy: '2027-01-22' }));
    const done = await screen.findByText(/Номерът му е 3F2A-91BC.*22 януари 2027 г\.$/u);
    expect(document.activeElement?.contains(done)).toBe(true);
    expect(sent()).toEqual([['/api/v1/data-requests/confirmations', { token: TOKEN }]]);
  });

  it('says it in English too', async () => {
    location.hash = TOKEN;
    answers.mockResolvedValue(Response.json({ number: '3F2A-91BC', answerBy: '2027-01-22' }));
    show(<ConfirmPage />, 'en');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await screen.findByText(/number is 3F2A-91BC\. We will answer you by January 22, 2027\.$/u);
  });

  it('asks for the letter again when there is no link in the address', () => {
    show(<ConfirmPage />);
    expect(main().querySelector('form')).toBeNull();
    expect(screen.getByRole('alert').textContent).toBeTruthy();
  });

  it.each([
    [404, /Тази връзка е изтекла/u],
    [429, /./u],
    [500, /./u],
    [409, /./u],
  ])('says what is wrong when the server answers %i', async (status, words) => {
    location.hash = TOKEN;
    answers.mockResolvedValue(Response.json({}, { status }));
    show(<ConfirmPage />);
    press();
    expect((await screen.findByRole('alert')).textContent).toMatch(words);
    expect(screen.getByRole('button', { name: 'Потвърди' })).toBeDefined();
  });

  it('leads from an old link to a new request', async () => {
    location.hash = TOKEN;
    answers.mockResolvedValue(Response.json({}, { status: 404 }));
    show(<ConfirmPage />);
    press();
    const link = await screen.findByRole('link', { name: 'ново искане' });
    expect(link.getAttribute('href')).toBe('/lichni-danni/iskane');
  });
});
