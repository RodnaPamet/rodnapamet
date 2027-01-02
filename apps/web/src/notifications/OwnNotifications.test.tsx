// @vitest-environment jsdom
import type { NotificationsPage, NotificationWishes } from '@rodnapamet/contracts';
import { NOTIFICATION_KINDS } from '@rodnapamet/domain';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import Page from '../../app/[locale]/moyat-profil/izvestiya/page.tsx';
import {
  addresses,
  alert,
  answer,
  answers,
  asked,
  fill,
  press,
  startAfresh,
} from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import type { Locale } from '../i18n/routing.ts';

type News = NotificationsPage['notifications'][number];

const ID = '0197f1f0-0000-7000-8000-000000000001';
const ITEM = '0197f1f0-0000-7000-8000-0000000000aa';
const PHOTO = { id: ITEM, title: 'Жътва', kind: 'photo', isPublished: true, isOwn: true };
const PUBLISHED: News = {
  ...{ id: ID, kind: 'item_published', topic: 'items', at: '2026-12-01T22:30:00.000Z' },
  ...{ isNew: false, item: PHOTO, settlement: null },
};
const aboutPlace = (kind: string): News => ({
  ...{ ...PUBLISHED, kind, topic: 'suggestions', item: null },
  settlement: { id: '12', name: 'Белица' },
});
const USUAL: NotificationWishes = {
  wishes: [
    { topic: 'items', channel: 'email', pace: 'daily' },
    { topic: 'suggestions', channel: 'email', pace: 'never' },
    { topic: 'items', channel: 'push', pace: 'at_once' },
    { topic: 'suggestions', channel: 'push', pace: 'daily' },
  ],
  quietHours: { timeZone: 'Europe/Sofia', from: 21, until: 8 },
  ...{ hasEmail: true, phones: 0 },
};

/** Opens the page for somebody with this news and these wishes. */
const enter = async ({
  news = [],
  wishes = {},
  locale = 'bg',
  next = null,
}: {
  readonly news?: News[];
  readonly wishes?: Partial<NotificationWishes>;
  readonly locale?: Locale;
  readonly next?: string | null;
} = {}) => {
  answer(200, { ...USUAL, ...wishes });
  answer(200, { notifications: news, next });
  const shown = show(<Page />, locale);
  await screen.findByRole('form');
  await waitFor(() => {
    expect(screen.queryByText(/^(Търсим новините|Looking for your news)/u)).toBeNull();
  });
  return shown;
};
const entries = () => screen.getAllByRole('listitem').filter((entry) => entry.querySelector('b'));
const linkOf = (entry = entries()[0]) => within(entry ?? document.body).queryByRole('link');
const select = (label: string) => screen.getByLabelText<HTMLSelectElement>(label);

beforeEach(startAfresh);

describe('whoever opens the page', () => {
  test('is asked to sign in', async () => {
    answer(401);
    show(<Page />);
    const link = await screen.findByRole('link', { name: 'Вход' });
    expect(link.getAttribute('href')).toBe('/#Login');
    expect(screen.queryByRole('form')).toBeNull();
  });

  test('can ask again if we did not answer', async () => {
    answer(500);
    show(<Page />);
    expect(await alert()).toBe('Не успяхме да покажем новините ти.');
    answer(200, USUAL);
    answer(200, { notifications: [], next: null });
    press('Опитай пак');
    await screen.findByText(/^Още няма нищо ново\./u);
  });

  test('is asked to sign in when the session ends before the news arrive', async () => {
    answer(200, USUAL);
    answer(401);
    show(<Page />);
    await screen.findByRole('link', { name: 'Вход' });
  });

  test('finds no mistakes on it, in both languages', async () => {
    for (const locale of ['bg', 'en'] as const) {
      const { container, unmount } = await enter({
        locale,
        news: [PUBLISHED],
        wishes: { phones: 1 },
      });
      expect(await accessibilityProblems(container)).toEqual([]);
      unmount();
    }
  });
});

describe('the news', () => {
  test('say what happened, to what and when, and lead there', async () => {
    await enter({ news: [PUBLISHED] });
    // The day is that of a clock in Bulgaria.
    expect(entries()[0]?.textContent).toBe('Записът ти се вижда от всичкиЖътва2 декември 2026 г.');
    expect(linkOf()?.getAttribute('href')).toBe(`/arhiv/${ITEM}`);
    expect(addresses()).toEqual([
      '/api/v1/account/notification-wishes',
      '/api/v1/account/notifications?',
    ]);
  });

  test('have words for everything that can happen, in both languages', async () => {
    for (const locale of ['bg', 'en'] as const) {
      const news = NOTIFICATION_KINDS.map((kind, at) => ({ ...PUBLISHED, kind, id: String(at) }));
      const { unmount } = await enter({ locale, news });
      const said = entries().map((entry) => entry.querySelector('b')?.textContent ?? '');
      expect(said).toHaveLength(NOTIFICATION_KINDS.length);
      expect(said.filter((words) => words === '' || words.includes('kinds.'))).toEqual([]);
      unmount();
    }
  });

  test.each([
    ['an own photograph', { isPublished: false }, `/prinos/zapis#${ITEM}`],
    ['an own interview', { isPublished: false, kind: 'audio' }, `/prinos/interviu#${ITEM}`],
    ['what somebody else brought', { isOwn: false }, `/arhiv/${ITEM}`],
  ])('lead to where %s is', async (_, more, address) => {
    await enter({ news: [{ ...PUBLISHED, item: { ...PHOTO, ...more } }] });
    expect(linkOf()?.getAttribute('href')).toBe(address);
  });

  test('lead to the own items, where a member says whether somebody is recognised rightly', async () => {
    await enter({ news: [{ ...PUBLISHED, kind: 'person_recognised', item: PHOTO }] });
    expect(linkOf()?.getAttribute('href')).toBe('/moyat-profil/zapisi');
  });

  test('lead nowhere once the item is not for the member any more', async () => {
    const gone = { ...PHOTO, title: null, kind: null, isPublished: false, isOwn: false };
    await enter({ news: [{ ...PUBLISHED, kind: 'text_correction_accepted', item: gone }] });
    expect(linkOf()).toBeNull();
    expect(screen.getByText('Този запис вече не се вижда на сайта.')).toBeDefined();
  });

  test('name an item without a title, and say nothing of a place that is gone', async () => {
    const untitled = { ...PHOTO, title: null, isPublished: false };
    await enter({
      news: [
        { ...PUBLISHED, kind: 'draft_ending', item: untitled },
        { ...aboutPlace('correction_accepted'), id: 'gone', settlement: null },
      ],
    });
    expect(entries().map((entry) => linkOf(entry)?.textContent)).toEqual([
      'Без заглавие',
      undefined,
    ]);
  });

  test.each([
    ['correction_accepted', 'Белица', '/popravka#12'],
    ['correction_declined', 'Белица', '/popravka#12'],
    ['place_added', 'Белица', '/lipsva-myasto'],
    ['place_declined', 'Близо до Белица', '/lipsva-myasto'],
    ['steward_declined', 'Белица', '/pazitel#12'],
  ])('lead to our answer about a place: %s', async (kind, words, address) => {
    await enter({ news: [aboutPlace(kind)] });
    expect([linkOf()?.textContent, linkOf()?.getAttribute('href')]).toEqual([words, address]);
  });

  test('are new until the member has looked at them', async () => {
    const older = { ...PUBLISHED, id: '0197f1f0-0000-7000-8000-000000000000' };
    answers.mockResolvedValue(Response.json({}));
    await enter({ news: [{ ...PUBLISHED, isNew: true }, older] });
    expect(entries().map((entry) => entry.querySelector('small')?.textContent)).toEqual([
      'Ново от 2 декември 2026 г.',
      '2 декември 2026 г.',
    ]);
    await waitFor(() => {
      expect(asked()).toEqual(['PUT /api/v1/account/notifications/seen', { last: ID }]);
    });
  });

  test('come in parts', async () => {
    await enter({ news: [PUBLISHED], next: ID });
    answer(200, {
      notifications: [aboutPlace('place_added')].map((one) => ({ ...one, id: '2' })),
      next: null,
    });
    press('По-стари новини');
    await waitFor(() => {
      expect(entries()).toHaveLength(2);
    });
    expect(asked()).toEqual([`GET /api/v1/account/notifications?&after=${ID}`]);
    expect(screen.queryByRole('button', { name: 'По-стари новини' })).toBeNull();
  });
});

describe('what the member wants to hear of', () => {
  test('is as they left it, and is kept as they choose', async () => {
    await enter();
    expect(select('Писма за твоите записи').value).toBe('daily');
    expect(select('Писма за твоите предложения').value).toBe('never');
    expect(screen.queryByLabelText(/телефона/u)).toBeNull();
    fill('Писма за твоите записи', 'never');
    fill('Тихи часове от', '22');
    fill('Тихи часове до', '7');
    answer(200);
    press('Запази избора');
    expect(await screen.findByText('Запазихме избора ти.')).toBeDefined();
    expect(asked()).toEqual([
      'PUT /api/v1/account/notification-wishes',
      {
        wishes: [
          { channel: 'email', topic: 'items', pace: 'never' },
          { channel: 'email', topic: 'suggestions', pace: 'never' },
        ],
        quietHours: { timeZone: 'Europe/Sofia', from: 22, until: 7 },
      },
    ]);
    expect(select('Писма за твоите записи').value).toBe('never');
  });

  test('can be chosen for a telephone too, once we know one', async () => {
    await enter({ wishes: { phones: 2 } });
    expect(select('Съобщения на телефона за записите ти').value).toBe('at_once');
    fill('Съобщения на телефона за предложенията ти', 'never');
    answer(200);
    press('Запази избора');
    await screen.findByText('Запазихме избора ти.');
    expect(asked()[1]).toMatchObject({
      wishes: [{}, {}, { channel: 'push', pace: 'at_once' }, { channel: 'push', pace: 'never' }],
    });
  });

  test('goes by another clock for whoever lives elsewhere', async () => {
    const quietHours = { timeZone: 'America/New_York', from: 21, until: 8 };
    await enter({ wishes: { quietHours } });
    const clock = select('По кой часовник');
    expect(clock.value).toBe('America/New_York');
    expect(clock.selectedOptions[0]?.textContent).toMatch(/ време \(New York\)$/u);
    fill('По кой часовник', 'Europe/Sofia');
    answer(200);
    press('Запази избора');
    await screen.findByText('Запазихме избора ти.');
    expect(asked()[1]).toMatchObject({ quietHours: { timeZone: 'Europe/Sofia' } });
  });

  test('does not help without an address, and the page says so', async () => {
    await enter({ wishes: { hasEmail: false } });
    const ways = screen.getByRole('link', { name: 'Добави го' });
    expect(ways.getAttribute('href')).toBe('/moyat-profil/vhod');
  });

  test.each([
    [429, /^Опитите станаха твърде много/u],
    [500, /^Нещо се обърка/u],
    [400, /^Нещо се обърка/u],
  ])('stays on the page if it could not be kept: %i', async (status, words) => {
    await enter();
    fill('Писма за твоите записи', 'never');
    answer(status);
    press('Запази избора');
    expect(await alert()).toMatch(words);
    expect(select('Писма за твоите записи').value).toBe('never');
  });

  test('is sent once, and not by somebody who is signed out', async () => {
    await enter();
    let arrive: (response: Response) => void = () => undefined;
    answers.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    const before = answers.mock.calls.length;
    press('Запази избора');
    press('Един момент…');
    expect(answers.mock.calls.length).toBe(before + 1);
    arrive(Response.json({}, { status: 401 }));
    await screen.findByRole('link', { name: 'Вход' });
  });
});
