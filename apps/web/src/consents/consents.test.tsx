// @vitest-environment jsdom
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as own from '../../app/[locale]/moyat-profil/saglasiya/page.tsx';
import * as slip from '../../app/[locale]/ottegli-saglasie/page.tsx';
import { show } from '../../tests/show.tsx';

const CODE = '123456789012';
const NEWS = {
  id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b',
  purpose: 'news',
  text: 'Искам новини по имейл.',
  language: 'bg',
  way: 'tap',
  givenAt: '2026-03-01T10:00:00.000Z',
  item: null,
};
const RECORDING = {
  id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6c',
  purpose: 'recording',
  text: 'My recording may be published.',
  language: 'en',
  way: 'spoken',
  givenAt: '2026-04-02T10:00:00.000Z',
  item: { id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6d', title: 'При чешмата' },
};

const answers = vi.fn<typeof fetch>();
beforeAll(teachDialogs);
beforeEach(() => {
  localStorage.clear();
  answers.mockReset();
  vi.stubGlobal('fetch', answers);
  location.hash = '';
});

const answer = (status: number, body: object = {}) => {
  answers.mockResolvedValueOnce(Response.json(body, { status }));
};
const press = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
};
/** Takes back the first consent of the list. */
const takeBack = async () => {
  const [first] = screen.getAllByRole('button', { name: 'Оттегли' });
  fireEvent.click(first ?? document.body);
  const dialog = await screen.findByRole('dialog', { name: 'Без това съгласие' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Оттегли' }));
};
const rows = () =>
  screen
    .queryAllByRole('listitem')
    .map((row) => [...row.querySelectorAll('[lang], span')].map((part) => part.textContent));
/** Method, address and content of every request. */
const asked = () =>
  answers.mock.calls.map(([to, how]) => [
    `${how?.method ?? 'GET'} ${to as string}`,
    ...(how?.body ? [JSON.parse(how.body as string) as unknown] : []),
  ]);
const says = (words: string) =>
  waitFor(() => {
    const places = screen.getAllByRole('status').map((place) => place.textContent);
    expect(places.join('\n')).toContain(words);
  });

describe('with the code of a slip', () => {
  const code = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Код за оттегляне' });
  const open = (typed = CODE) => {
    fireEvent.change(code(), { target: { value: typed } });
    press('Покажи съгласията');
  };

  it('somebody sees word for word what they have agreed to', async () => {
    show(<slip.default />);
    answer(200, { language: 'bg', consents: [NEWS, RECORDING] });
    open('1234 5678 9012');
    await screen.findByText('Това са съгласията, дадени с този код.');
    expect(rows()).toEqual([
      ['Искам новини по имейл.', 'Дадено на сайта, 1 март 2026 г.'],
      [
        'My recording may be published.',
        'Дадено на глас, 2 април 2026 г.',
        'Отнася се за: При чешмата',
      ],
    ]);
    const link = screen.getByRole<HTMLAnchorElement>('link', { name: 'При чешмата' });
    expect(link.pathname).toBe(`/arhiv/${RECORDING.item.id}`);
    expect(screen.getByText(RECORDING.text).lang).toBe('en');
    expect(document.activeElement?.textContent).toMatch(/^Това са съгласията/u);
    expect(asked()).toEqual([['POST /api/v1/consent-slips', { code: '1234 5678 9012' }]]);
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('they take one back, and the others stay', async () => {
    show(<slip.default />);
    answer(200, { language: 'bg', consents: [NEWS, RECORDING] });
    open();
    await screen.findByText(NEWS.text);
    answer(200);
    await takeBack();
    await says('Съгласието е оттеглено.');
    expect(asked()[1]).toEqual([
      'POST /api/v1/consent-slips/withdrawals',
      { code: CODE, consent: NEWS.id },
    ]);
    expect(rows()).toHaveLength(1);
    expect(screen.getByText(RECORDING.text)).toBeDefined();
  });

  it('nothing happens to a consent if they change their mind', async () => {
    show(<slip.default />);
    answer(200, { language: 'bg', consents: [NEWS] });
    open();
    await screen.findByText(NEWS.text);
    press('Оттегли');
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Затвори' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(rows()).toHaveLength(1);
    expect(answers).toHaveBeenCalledTimes(1);
  });

  it('a consent that was taken back elsewhere leaves the list without a promise', async () => {
    show(<slip.default />);
    answer(200, { language: 'bg', consents: [NEWS] });
    open();
    await screen.findByText(NEWS.text);
    answer(404);
    await takeBack();
    await screen.findByText('Няма съгласия, които да се оттеглят.');
    expect(screen.queryByText('Готово. Съгласието е оттеглено.')).toBeNull();
  });

  it('the link in a letter opens the slip at once and leaves no code in the address', async () => {
    location.hash = `#${CODE}`;
    answer(200, { language: 'bg', consents: [NEWS] });
    show(<slip.default />);
    await screen.findByText(NEWS.text);
    expect(document.activeElement).toBe(document.body);
    expect(asked()).toEqual([['POST /api/v1/consent-slips', { code: CODE }]]);
    expect(location.hash).toBe('');
  });

  it('so does a link followed while the page is open', async () => {
    show(<slip.default />);
    answer(200, { language: 'bg', consents: [NEWS] });
    location.hash = `#${CODE}`;
    await screen.findByText(NEWS.text);
    expect(location.hash).toBe('');
  });

  it('another code starts with an empty field that has the focus', async () => {
    show(<slip.default />);
    answer(200, { language: 'bg', consents: [] });
    open();
    await screen.findByText('Няма съгласия, които да се оттеглят.');
    press('Друг код');
    expect(code().value).toBe('');
    expect(document.activeElement).toBe(code());
  });

  it.each([
    [400, { error: { fields: ['body.code'] } }, 'Кодът е от 12 цифри.'],
    [404, {}, 'Няма съгласие с такъв код.'],
  ])('a mistake (%i) is shown at the field, with what was typed', async (status, body, words) => {
    show(<slip.default />);
    answer(status, body);
    open('12345678901');
    await waitFor(() => {
      expect(code().getAttribute('aria-invalid')).toBe('true');
    });
    expect(screen.getByText(words, { exact: false })).toBeDefined();
    expect(code().value).toBe('12345678901');
    expect(document.activeElement).toBe(code());
  });

  it.each([
    [429, 'Опитите станаха твърде много.'],
    [500, 'Нещо се обърка'],
  ])('a refusal (%i) says what to do and keeps the code', async (status, words) => {
    show(<slip.default />);
    answer(status);
    open();
    expect((await screen.findByRole('alert')).textContent).toContain(words);
    expect(code().value).toBe(CODE);
  });
});

describe('a member', () => {
  const start = async (consents: object[]) => {
    answer(200, { consents });
    show(<own.default />);
    await screen.findByText(/^Тук са съгласията/u);
  };
  const offer = () => screen.queryByText('Новини по имейл');

  it('sees their consents and can end each of them', async () => {
    await start([NEWS, RECORDING]);
    expect(rows()).toHaveLength(2);
    expect(offer()).toBeNull();
    expect(await accessibilityProblems(document.body)).toEqual([]);
    answer(200);
    await takeBack();
    await says('Съгласието е оттеглено.');
    expect(asked()[1]).toEqual([`DELETE /api/v1/consents/${NEWS.id}`]);
    expect(rows()).toHaveLength(1);
    // Whoever has left the news can come back.
    expect(offer()).toBeDefined();
  });

  it('asks for our news with one press', async () => {
    await start([]);
    expect(screen.getByText('Няма съгласия, които да се оттеглят.')).toBeDefined();
    answer(201, NEWS);
    answer(200, { consents: [NEWS] });
    press('Съгласие');
    await says('Готово, ще ти пишем.');
    await screen.findByText(NEWS.text);
    expect(asked()[1]).toMatchObject([
      'POST /api/v1/consents',
      { purpose: 'news', textVersion: 1, language: 'bg' },
    ]);
    expect(offer()).toBeNull();
  });

  it.each([
    [409, 'Добави го', '/moyat-profil/vhod'],
    [403, 'профила ти', '/moyat-profil'],
  ])('learns what is missing for the news (%i)', async (status, name, to) => {
    await start([]);
    answer(status);
    press('Съгласие');
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByRole('link', { name }).getAttribute('href')).toBe(to);
  });

  it('who has signed out elsewhere sees the way in', async () => {
    await start([]);
    answer(401);
    press('Съгласие');
    expect((await screen.findByRole('link', { name: 'Вход' })).getAttribute('href')).toBe(
      '/#Login',
    );
  });

  it('can try again if the consents did not come', async () => {
    answer(500);
    show(<own.default />);
    await screen.findByText('Не успяхме да намерим съгласията ти.');
    answer(200, { consents: [NEWS] });
    press('Опитай пак');
    await screen.findByText(NEWS.text);
  });

  it('sees a consent that was taken back elsewhere go away', async () => {
    await start([NEWS]);
    answer(404);
    answer(200, { consents: [] });
    await takeBack();
    await screen.findByText('Няма съгласия, които да се оттеглят.');
  });
});
