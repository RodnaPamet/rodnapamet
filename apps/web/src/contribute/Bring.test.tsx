// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Page from '../../app/[locale]/prinos/page.tsx';
import { addresses, answer, answers, press, startAfresh } from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import type { Sending, Sent } from '../uploads/send.ts';

const here = vi.hoisted(() => ({
  send: undefined as ((file: File, sending: Sending) => Promise<Sent>) | undefined,
}));
vi.mock('../uploads/send.ts', () => ({
  sendFile: (file: File, sending: Sending) => here.send?.(file, sending),
}));

const photo = (name: string) => new File(['1234567890'], name, { type: 'image/jpeg' });
const HARVEST = {
  ...{ id: 'a', kind: 'photo', title: 'Жътва край реката', state: 'in_review' },
  ...{ changedAt: '2026-12-20T10:00:00.000Z', first: null },
};
const list = (...items: object[]) => answer(200, { items, next: null });

beforeEach(() => {
  startAfresh();
  here.send = () => Promise.resolve({ outcome: 'arrived', id: 'f' });
});

async function open(number = '') {
  history.replaceState(null, '', `/prinos${number}`);
  answer(200, { name: 'Боян' });
  answer(200, { takedowns: [] });
  list(HARVEST);
  show(<Page />);
  await screen.findByText('Жътва край реката');
}

const choose = (...names: string[]) =>
  userEvent.upload(screen.getByLabelText(/Снимки от телефона/u), names.map(photo));
const choosePages = (...pages: File[]) =>
  userEvent.upload(screen.getByLabelText(/Снимки на страниците или PDF/u), pages);
const pdf = (name: string) => new File(['%PDF'], name, { type: 'application/pdf' });
const sound = (name: string) => new File(['ftyp'], name, { type: 'audio/mp4' });
/** Whether the browser asks before the page goes. */
const isAsked = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
const lineOf = (name: string) =>
  within(screen.getByText(name).closest('li') ?? expect.fail()).getByText(/.*/u, {
    selector: 'span',
  }).textContent;

describe('what a member gives', () => {
  it('stands in a list with how far it is', async () => {
    await open();
    expect(screen.getByText('Чака някой от нас да го види')).toBeTruthy();
    expect(screen.getByText('Последно на 20 декември 2026 г.')).toBeTruthy();
  });

  it('leads to its page once it is on the site, and only then', async () => {
    answer(200, { name: 'Боян' });
    answer(200, { takedowns: [] });
    list(HARVEST, { ...HARVEST, id: 'b', title: 'Седянка', state: 'published' });
    show(<Page />);
    await screen.findByText('Седянка');

    const ways = screen.getAllByRole('link', { name: 'Виж страницата' });

    expect(ways.map((way) => way.getAttribute('href'))).toEqual(['/arhiv/b']);
  });

  it('is sent, and the list is read anew', async () => {
    await open();
    await choose('едно.jpg');
    expect(screen.getByText('Избрани снимки: 1')).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    answer(201, { id: '1' });
    list(HARVEST, { ...HARVEST, id: '1', title: null, state: 'draft' });

    press('Изпрати снимките');

    expect(await screen.findByText(/Снимките са при нас/u)).toBeTruthy();
    expect(lineOf('едно.jpg')).toBe('Пристигна');
    expect(await screen.findByText('Без заглавие')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Изпрати снимките' })).toBeNull();
  });

  it('may be an album, or two sides of one photograph', async () => {
    await open();
    await choose('лице.jpg', 'гръб.jpg');
    expect(screen.getAllByRole('radio')).toHaveLength(7);
    await choose('1.jpg', '2.jpg', '3.jpg');
    expect(screen.getAllByRole('radio')).toHaveLength(6);
    await userEvent.click(screen.getByLabelText('Всички са от един албум'));
    answer(201, { id: '1' });
    list();

    press('Изпрати снимките');

    await screen.findByText(/Снимките са при нас/u);
    const [, begun] = answers.mock.calls.find(([, how]) => how?.method === 'POST') ?? [];
    expect(begun?.body).toBe('{"kind":"album"}');
  });

  it('may be a book, whose pages go by the names of their files', async () => {
    await open();
    await userEvent.click(screen.getByLabelText('Книга, вестник или списание'));
    await choosePages(...['стр 10.jpg', 'стр 2.jpg', 'стр 1.jpg'].map(photo));
    expect(screen.getByText(/Първи е стр 1.jpg, последен е стр 10.jpg\./u)).toBeTruthy();
    const sent: string[] = [];
    here.send = ({ name }, { kind }) => {
      sent.push(`${kind} ${name}`);
      return Promise.resolve({ outcome: 'arrived', id: 'f' });
    };
    answer(201, { id: '1' });
    list();

    press('Изпрати файловете');

    await screen.findByText(/Файловете са при нас/u);
    expect(sent).toEqual(['book стр 1.jpg', 'book стр 2.jpg', 'book стр 10.jpg']);
    expect(addresses().filter((to) => to.endsWith('/items'))).toHaveLength(1);
  });

  it('may be a talk that was recorded in several parts', async () => {
    await open();
    expect(screen.queryByText('как да го запишеш')).toBeNull();
    await userEvent.click(screen.getByLabelText(/^Запис на разговор/u));
    const how = screen.getByRole('link', { name: 'как да го запишеш' });
    expect(how.getAttribute('href')).toBe('/prinos/interviu');
    const field = screen.getByLabelText(/^Звукозапис от телефона/u);
    expect(field.getAttribute('accept')).toMatch(/^audio/u);
    await userEvent.upload(field, [sound('част 2.m4a'), sound('част 1.m4a')]);
    expect(screen.getByText(/Първи е част 1.m4a, последен е част 2.m4a\./u)).toBeTruthy();
    expect(screen.getByLabelText('Части от един разговор са')).toHaveProperty('checked', true);
    answer(201, { id: '1' });
    list({ ...HARVEST, id: '1', kind: 'audio', title: 'Седенките', state: 'draft' });

    press('Изпрати файловете');

    const talk = await screen.findByRole('link', { name: 'Седенките' });
    expect(talk.getAttribute('href')).toBe('/prinos/interviu#1');
    const begun = answers.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(begun.map(([, init]) => init?.body)).toEqual(['{"kind":"audio"}']);
  });

  it('may be several documents, each in a file of its own', async () => {
    await open();
    await userEvent.click(screen.getByLabelText(/^Документ/u));
    await choosePages(pdf('писмо.pdf'), pdf('акт.pdf'));
    await userEvent.click(screen.getByLabelText('Всеки файл е нещо отделно'));
    answer(201, { id: '1' });
    answer(201, { id: '2' });
    list();

    press('Изпрати файловете');

    await screen.findByText(/Файловете са при нас/u);
    const begun = answers.mock.calls.filter(([, how]) => how?.method === 'POST');
    expect(begun.map(([, how]) => how?.body)).toEqual([
      ...['{"kind":"document"}', '{"kind":"document"}'],
    ]);
  });

  it('can be called something else if it was refused, without choosing it again', async () => {
    await open();
    await userEvent.upload(screen.getByLabelText(/Снимки от телефона/u), pdf('акт.pdf'), {
      applyAccept: false,
    });
    answer(201, { id: '1' });
    answer(200, {});
    here.send = () => Promise.resolve({ outcome: 'wrong', wrong: 'type' });
    press('Изпрати снимките');
    await screen.findByRole('alert');
    expect(lineOf('акт.pdf')).toContain('документите и книгите могат да са и PDF');

    await userEvent.click(screen.getByLabelText(/^Документ/u));

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Избрани файлове: 1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Изпрати файловете' })).toBeTruthy();
  });

  it('shows its way, asks before somebody leaves in the middle, and can be stopped', async () => {
    await open();
    await choose('едно.jpg', 'две.jpg');
    answer(201, { id: '1' });
    here.send = (_, { onCourse, signal }) => {
      onCourse({ now: 'sending', sent: 5 });
      return new Promise((resolve) => {
        signal.addEventListener('abort', () => {
          resolve({ outcome: 'stopped' });
        });
      });
    };
    press('Изпрати снимките');

    await vi.waitFor(() => {
      expect(lineOf('едно.jpg')).toBe('Пътува: 50 %');
    });
    expect(lineOf('две.jpg')).toBe('Чака реда си');
    expect(screen.getByRole<HTMLProgressElement>('progressbar').value).toBe(50);
    expect(isAsked()).toBe(true);

    press('Спри');

    expect((await screen.findByRole('alert')).textContent).toContain('Нито една не пристигна');
    expect(lineOf('две.jpg')).toContain('Спрян е');
    // React tidies up a moment after it has shown the words.
    await vi.waitFor(() => {
      expect(isAsked()).toBe(false);
    });
  });

  it.each<[Sent, string]>([
    [{ outcome: 'wrong', wrong: 'film' }, 'Това е филм.'],
    [{ outcome: 'unreadable' }, 'Избери го пак.'],
    [{ outcome: 'gone' }, 'вече го няма'],
  ])('says beside each file why it did not arrive: %j', async (sent, words) => {
    await open();
    await choose('едно.jpg');
    answer(201, { id: '1' });
    answer(200, {});
    here.send = () => Promise.resolve(sent);
    press('Изпрати снимките');
    await screen.findByRole('alert');
    expect(lineOf('едно.jpg')).toContain(words);
  });

  it('is only for members', async () => {
    answer(401, {});
    show(<Page />);
    expect(await screen.findByText(/профилът ти не е отворен/u)).toBeTruthy();
    expect(screen.queryByLabelText(/Снимки от телефона/u)).toBeNull();
  });
});

describe('whoever comes from the page of a place', () => {
  const PLACE = '/api/v1/settlements/12/content';
  const SENTENCE = /отива в архива на Белица/u;
  /** The page asks for the member, for what they gave, for what we took down and for the place all at once. */
  const comeFor = async (place: Response) => {
    answers.mockImplementation((to) =>
      Promise.resolve(
        to === PLACE
          ? place
          : Response.json({ id: 'n', items: [HARVEST], next: null, takedowns: [] }),
      ),
    );
    history.replaceState(null, '', '/prinos#12');
    show(<Page />);
    await screen.findByText('Жътва край реката');
  };
  const send = async () => {
    await choose('едно.jpg');
    press('Изпрати снимките');
    await screen.findByText(/Снимките са при нас/u);
    const begun = answers.mock.calls.find(([, how]) => how?.method === 'POST');
    return JSON.parse(begun?.[1]?.body as string) as object;
  };

  it('reads where the photographs go, and they go there', async () => {
    await comeFor(Response.json({ place: { id: '12', name: 'Белица' } }));
    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(await send()).toEqual({ kind: 'photo', settlement: '12' });
  });

  it('gives them without a place while we do not know it', async () => {
    await comeFor(Response.json({ error: { code: 'not_found' } }, { status: 404 }));
    expect(await send()).toEqual({ kind: 'photo' });
    expect(screen.queryByText(SENTENCE)).toBeNull();
  });

  it('is not asked anything about something else behind the #', async () => {
    await open('#content');
    expect(addresses().filter((to) => to.includes('settlements'))).toEqual([]);
  });
});
