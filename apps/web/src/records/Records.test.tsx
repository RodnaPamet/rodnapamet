// @vitest-environment jsdom
import type {
  LinksPage,
  OwnItemsInSum,
  OwnItemsPage,
  OwnTextCorrections,
} from '@rodnapamet/contracts';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import Page from '../../app/[locale]/moyat-profil/zapisi/page.tsx';
import {
  addresses,
  alert,
  answers,
  asked,
  press,
  startAfresh,
  unfold,
} from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import type { Locale } from '../i18n/routing.ts';

type Item = OwnItemsPage['items'][number];
type Link = LinksPage['links'][number];
type Correction = OwnTextCorrections['corrections'][number];

const PHOTO = '0197f1f0-0000-7000-8000-0000000000a1';
const TALK = '0197f1f0-0000-7000-8000-0000000000a2';
const LINKS = `/api/v1/archive/items/${PHOTO}/links`;
const SECRET = 'Aa-_'.padEnd(43, '9');
const NOTHING: OwnItemsInSum = { drafts: 0, waiting: 0, published: 0, hidden: 0, views: 0 };

const item = (about: Partial<Item> = {}): Item => ({
  ...{ id: PHOTO, kind: 'photo', title: 'Жътва', state: 'draft', first: null, views: 0 },
  ...{ changedAt: '2026-12-10T10:00:00.000Z', ...about },
});
const link = (about: Partial<Link> = {}): Link => ({
  ...{ id: '0197f1f0-0000-7000-8000-0000000000b1', madeAt: '2026-12-20T10:00:00.000Z' },
  ...{ endsAt: '2027-01-03T10:00:00.000Z', openedAt: null, openedBy: null, ...about },
});

interface Archive {
  sums: OwnItemsInSum | number;
  drafts: Item[];
  sent: Item[];
  links: Link[];
  corrections: OwnTextCorrections | number;
  /** What the server says when somebody makes a link or stops one. */
  change: number;
}

/** A server that holds this. What a test changes in it is there when the page asks the next time. */
const holding = (about: Partial<Archive> = {}): Archive => {
  const archive = {
    sums: NOTHING,
    drafts: [],
    sent: [],
    links: [],
    corrections: { corrections: [], next: null },
    change: 200,
    ...about,
  };
  const said = (body: unknown, status = 200) => Promise.resolve(Response.json(body, { status }));
  answers.mockImplementation((to, init) => {
    const { sums, drafts, sent, links, corrections, change } = archive;
    if (init?.method === 'POST') {
      return said({ id: 'new', token: SECRET, endsAt: '2027-01-16T10:00:00.000Z' }, change);
    }
    if (init?.method === 'DELETE') return said({}, change);
    switch (to) {
      case '/api/v1/account/archive':
        return typeof sums === 'number' ? said({}, sums) : said(sums);
      case '/api/v1/account/items?only=drafts':
        return said({ items: drafts, next: null });
      case '/api/v1/account/items?only=sent':
        return said({ items: sent, next: null });
      case '/api/v1/account/text-corrections?':
        return typeof corrections === 'number' ? said({}, corrections) : said(corrections);
      case '/api/v1/account/recognitions?':
        return said({ recognitions: [], next: null });
      default:
        return said({ links });
    }
  });
  return archive;
};

const facts = () =>
  [...document.querySelectorAll('dl > div, dl')]
    .flatMap((list) => [...list.querySelectorAll(':scope > dt')])
    .map((name) => `${name.textContent} ${name.nextElementSibling?.textContent ?? ''}`);
const open = async (locale: Locale = 'bg') => {
  const shown = show(<Page />, locale);
  await screen.findByText(/^(Броим само|We only count)/u);
  return shown;
};
const give = async () => {
  await open();
  await screen.findByText('Жътва');
  unfold('Покажи го на един човек');
  await screen.findByRole('button', { name: 'Направи връзка: Жътва' });
};
const make = () => {
  press('Направи връзка: Жътва');
};
/** Where somebody can make links for an item. The menu of the page folds too. */
const fold = () =>
  screen.queryAllByRole('group').find(({ textContent }) => textContent.startsWith('Покажи го'));
/** The links that the page lists. */
const lines = () =>
  [...within(fold() ?? document.body).queryAllByRole('listitem')].map(
    ({ textContent }) => textContent,
  );

beforeEach(startAfresh);

describe('"My items"', () => {
  test('asks whoever is not signed in to do so', async () => {
    holding({ sums: 401 });
    show(<Page />);
    const signIn = await screen.findByRole('link', { name: 'Вход' });
    expect(signIn.getAttribute('href')).toBe('/#Login');
    expect(addresses()).toEqual(['/api/v1/account/archive']);
  });

  test('can ask again if we did not answer', async () => {
    const archive = holding({ sums: 500 });
    show(<Page />);
    await alert();
    archive.sums = NOTHING;
    press('Опитай пак');
    await screen.findByText('Няма направени записи!');
  });

  test('says so to whoever has brought nothing, and leads to where that begins', async () => {
    holding();
    await open();
    await screen.findByText('Няма започнати записи.');
    await screen.findByText('Няма направени записи!');
    const start = screen.getByRole('link', { name: 'Нов запис' });
    expect(start.getAttribute('href')).toBe('/prinos');
    expect(facts()).toEqual(['Чернови 0', 'Чакат преглед 0', 'На сайта 0', 'Отваряния 0']);
  });

  test('counts what there is, and what is hidden only if there is something', async () => {
    holding({ sums: { drafts: 2, waiting: 1, published: 7, hidden: 1, views: 1204 } });
    await open();
    expect(facts()).toEqual([
      ...['Чернови 2', 'Чакат преглед 1', 'На сайта 7', 'Скрити от сайта 1', 'Отваряния 1204'],
    ]);
  });

  test('keeps drafts apart from what was sent, and says how often each was opened', async () => {
    holding({
      drafts: [item()],
      sent: [
        item({ id: TALK, kind: 'audio', title: 'Разговор', state: 'published', views: 41 }),
        item({ id: 'c', title: 'Сватба', state: 'in_review' }),
      ],
    });
    await open();
    const talk = (await screen.findByText('Разговор')).closest('li');
    const inTalk = within(talk ?? document.body);
    inTalk.getByText('Отваряния: 41');
    expect(inTalk.getAllByRole('link').map((each) => each.getAttribute('href'))).toEqual([
      `/prinos/interviu#${TALK}`,
      `/arhiv/${TALK}`,
    ]);
    // Everybody can see it already.
    expect(inTalk.queryByRole('group')).toBeNull();
    const wedding = within(screen.getByText('Сватба').closest('li') ?? document.body);
    wedding.getByRole('group');
    expect(wedding.queryByText(/^Отваряния/u)).toBeNull();
    const [drafts, sent] = screen.getAllByRole('heading', { level: 2 });
    expect([drafts?.textContent, sent?.textContent]).toEqual([
      'Чернови',
      'Изпратени и публикувани',
    ]);
    const photo = screen.getByText('Жътва');
    expect(
      (drafts?.compareDocumentPosition(photo) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      (sent?.compareDocumentPosition(photo) ?? 0) & Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
  });

  test('shows nobody what has no title yet or is hidden', async () => {
    holding({ drafts: [item({ title: null })], sent: [item({ id: 'c', state: 'hidden' })] });
    await open();
    await screen.findByText('Жътва');
    expect(fold()).toBeUndefined();
  });

  test('reads well in both languages and has no accessibility problems', async () => {
    for (const locale of ['bg', 'en'] as const) {
      holding({ drafts: [item()], sent: [item({ id: TALK, state: 'published', views: 3 })] });
      const { container, unmount } = await open(locale);
      await screen.findAllByText('Жътва');
      expect(await accessibilityProblems(container)).toEqual([]);
      unmount();
    }
  });
});

describe('a link for one person', () => {
  test('is asked for only once somebody opens the part with the links', async () => {
    holding({ drafts: [item()] });
    await open();
    await screen.findByText('Жътва');
    expect(addresses()).not.toContain(LINKS);
    unfold('Покажи го на един човек');
    await screen.findByRole('button', { name: 'Направи връзка: Жътва' });
    expect(addresses().at(-1)).toBe(LINKS);
  });

  test('is shown whole only once, to be sent at once', async () => {
    const archive = holding({ drafts: [item()] });
    const copied = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { clipboard: { writeText: copied } });
    await give();
    archive.links = [link({ id: 'new' })];
    make();
    const address = await screen.findByText(`${location.origin}/spodeleno#${SECRET}`);
    expect(answers.mock.calls.some(([to, init]) => to === LINKS && init?.method === 'POST')).toBe(
      true,
    );
    await screen.findByText(/^Направена на 20 декември 2026/u);
    press('Изпрати връзката');
    await screen.findByText(/^Връзката е копирана\./u);
    expect(copied).toHaveBeenCalledWith(address.textContent);
  });

  test('says whether and by whom it was opened', async () => {
    holding({
      drafts: [item()],
      links: [
        link(),
        link({ id: 'b2', openedAt: '2026-12-21T10:00:00.000Z', openedBy: 'Донка {day}' }),
        link({ id: 'b3', openedAt: '2026-12-22T10:00:00.000Z' }),
      ],
    });
    await give();
    expect(lines().map((line) => line.replace(/^.*?2026 г\./u, ''))).toEqual([
      'Още никой не я е отворил. Може да се отвори до 3 януари 2027 г.Спри връзката',
      'Отворена от Донка {day} на 21 декември 2026 г.Спри връзката',
      'Отворена на 22 декември 2026 г. от човек, който не е написал името сиСпри връзката',
    ]);
  });

  test('can be stopped, and then its address is gone from the page too', async () => {
    const archive = holding({ drafts: [item()] });
    await give();
    archive.links = [link({ id: 'new' })];
    make();
    await screen.findByText(/^Направена на/u);
    archive.links = [];
    press('Спри връзката');
    await screen.findByText('Връзката вече не работи.');
    const { calls } = answers.mock;
    const stopped = calls.find(([, init]) => init?.method === 'DELETE');
    expect(stopped?.[0]).toBe(`${LINKS}/new`);
    await vi.waitFor(() => {
      expect(lines()).toEqual([]);
    });
    expect(document.body.textContent).not.toContain(SECRET);
  });

  test('stays on the page if another one is stopped', async () => {
    const archive = holding({ drafts: [item()], links: [link()] });
    await give();
    make();
    await screen.findByText(/^Връзката е готова/u);
    archive.links = [];
    press('Спри връзката');
    await screen.findByText('Връзката вече не работи.');
    expect(document.body.textContent).toContain(SECRET);
  });

  test.each([
    [409, /^Този запис сега не може да се покаже така/u],
    [429, /^Връзките към този запис станаха много/u],
    [500, /^Не стана\. Опитай пак/u],
  ])('is not made when the server says %i', async (change, words) => {
    holding({ drafts: [item()], change });
    await give();
    make();
    expect(await alert()).toMatch(words);
    expect(asked()[0]).toBeDefined();
    expect(document.body.textContent).not.toContain(SECRET);
  });

  test('asks for the links again if they did not come', async () => {
    holding({ drafts: [item()] });
    await open();
    await screen.findByText('Жътва');
    answers.mockResolvedValueOnce(Response.json({}, { status: 500 }));
    unfold('Покажи го на един човек');
    await alert();
    fireEvent.click(screen.getByRole('button', { name: 'Опитай пак' }));
    await screen.findByRole('button', { name: 'Направи връзка: Жътва' });
  });
});

test('whom others have recognised comes once somebody opens the list', async () => {
  holding();
  await open();
  expect(addresses()).not.toContain('/api/v1/account/recognitions?');
  unfold('Кого познават на снимките ти');
  await screen.findByText('Никой не чака отговора ти.');
});

describe('the corrections of texts', () => {
  const correction = (about: Partial<Correction> = {}): Correction => ({
    ...{ id: '0197f1f0-0000-7000-8000-0000000000c1', sentAt: '2026-12-20T10:00:00.000Z' },
    ...{ state: 'waiting', decidedAt: null, reason: null, isWhole: false },
    about: {
      ...{ item: { id: PHOTO, title: 'Песни' }, number: 12, sound: null },
      changes: [{ at: 0, before: ['ПѢСНИ'], after: ['НАРОДНИ ПѢСНИ'] }],
    },
    ...about,
  });
  const corrected = async (corrections: OwnTextCorrections | number, locale: Locale = 'bg') => {
    holding({ corrections });
    await open(locale);
    expect(addresses()).not.toContain('/api/v1/account/text-corrections?');
    unfold(locale === 'bg' ? 'Твоите поправки на текстове' : 'Your corrections of texts');
  };
  const texts = () => screen.getAllByRole('listitem').map(({ textContent }) => textContent);

  test('come once somebody opens the list, with what became of them', async () => {
    const decided: Partial<Correction> = {
      id: 'declined',
      state: 'declined',
      reason: 'На страницата не пише така.',
      decidedAt: '2026-12-22T10:00:00.000Z',
    };
    await corrected({ corrections: [correction(), correction(decided)], next: null });
    const [page] = await screen.findAllByRole('link', { name: 'Песни, страница 12' });
    expect(page?.getAttribute('href')).toBe(`/popravka/tekst#${PHOTO}/12`);
    const [waits, declined] = texts().slice(-2);
    expect(waits).toMatch(/^Чака отговорИзпратена на 20 декември 2026 г\.Песни.*НАРОДНИ ПѢСНИ$/u);
    expect(declined).toMatch(/^Отказана на 22 декември 2026 г\./u);
    expect(declined).toMatch(/Отговорът ни: На страницата не пише така\.$/u);
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  test('say where in a recording it is, and that somebody has checked every line', async () => {
    const sound = { part: 1, seconds: 900, from: 600, to: 900 };
    const about = { item: { id: TALK, title: 'A talk' }, number: 2, sound, changes: [] };
    await corrected({ corrections: [correction({ about, isWhole: true })], next: null }, 'en');
    await screen.findByRole('link', { name: 'A talk, part 1, from 10:00 to 15:00' });
    expect(texts().at(-1)).toMatch(/Every line has been checked\.$/u);
  });

  test('do not say what was in an item that nobody can see at the moment', async () => {
    await corrected({ corrections: [correction({ about: null })], next: null });
    await screen.findByText(/^Записът в момента не се вижда/u);
  });

  test('can be none at all', async () => {
    await corrected({ corrections: [], next: null });
    await screen.findByText('Още няма твои поправки на текстове.');
  });

  test('say so if they did not come', async () => {
    await corrected(500);
    expect(await alert()).toBe('Не успяхме да заредим поправките ти.');
  });
});
