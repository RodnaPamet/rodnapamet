// @vitest-environment jsdom
import type {
  OpenedPlacePage,
  OwnProfile,
  PlaceVersions,
  WaitingCorrections,
  WaitingTextCorrections,
} from '@rodnapamet/contracts';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { act, screen, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, test } from 'vitest';
import {
  addresses,
  alert,
  answer,
  answers,
  asked,
  fill,
  focusWhen,
  press,
  startAfresh,
  unfold,
} from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import { MESSAGES } from '../i18n/messages.ts';
import type { Locale } from '../i18n/routing.ts';
import { Desk } from './Desk.tsx';

type Correction = WaitingCorrections['corrections'][number];
type Version = PlaceVersions['versions'][number];
type Name = Version['facts']['names'][number];

const TRYAVNA = { id: '11', name: 'Трявна', kind: 'town', municipality: 'Габрово' } as const;
const FORMER: Name = {
  name: 'Тревненци',
  kind: 'former',
  language: 'bg',
  since: null,
  until: 1934,
  source: 'geonames',
};
const FOREIGN: Name = {
  name: 'Tirevne',
  kind: 'foreign',
  language: 'tr',
  since: null,
  until: null,
  source: 'members',
};
const factsWith = (...names: Name[]) => ({
  ours: null,
  point: { latitude: 42.8667, longitude: 25.4833 },
  names,
  history: null,
});
const PAGE: OpenedPlacePage = {
  place: TRYAVNA,
  language: null,
  version: 3,
  facts: factsWith(FORMER),
  canDecide: true,
};

const id = (number: number) => `0197f1f0-0000-7000-8000-00000000000${number}`;
const waits = (number: number, more: Partial<Correction> = {}): Correction => ({
  id: id(number),
  place: TRYAVNA,
  sentAt: '2026-12-01T10:00:00.000Z',
  changes: { names: [{ before: null, after: FOREIGN }] },
  source: 'Разказа ми баба ми.',
  fits: true,
  isYours: false,
  member: null,
  ...more,
});
const waiting = (corrections: Correction[] = [], next: string | null = null) => ({
  corrections,
  next,
});

type TextCorrection = WaitingTextCorrections['corrections'][number];
const BOOK = { id: id(7), title: 'Песни от нашия край' };
const textWaits = (number: number, more: Partial<TextCorrection> = {}): TextCorrection => ({
  ...{ id: id(number), item: BOOK, number: 12, sentAt: '2026-12-02T10:00:00.000Z' },
  changes: [{ at: 3, before: ['огъ нашия край'], after: ['отъ нашия край'] }],
  ...{ sound: null, isWhole: false, fits: true, isYours: false, member: null },
  ...more,
});
const waitingTexts = (
  corrections: TextCorrection[] = [],
  next: string | null = null,
): WaitingTextCorrections => ({ corrections, next });

const FIRST: Version = {
  number: 1,
  madeAt: '2026-11-01T10:00:00.000Z',
  facts: factsWith(FORMER),
  source: null,
  restored: null,
};
const SECOND: Version = {
  number: 2,
  madeAt: '2026-11-20T10:00:00.000Z',
  facts: factsWith(FORMER, FOREIGN),
  source: 'Пише го в стар тефтер.',
  restored: null,
};
const THIRD: Version = {
  number: 3,
  madeAt: '2026-11-25T10:00:00.000Z',
  facts: factsWith(FORMER),
  source: null,
  restored: 1,
};
const versions = (list: Version[] = [], next: number | null = null) => ({ versions: list, next });

const desk = (language: Locale = 'bg') => {
  const { corrections, correction, interview, settlement, text } = MESSAGES[language];
  const { answers: common, waiting: ofWaiting, versions: ofVersions, texts } = corrections;
  return (
    <Desk
      paths={{
        profile: '/api/v1/profile',
        open: '/api/v1/settlements/{settlement}/content',
        list: '/api/v1/corrections',
        decide: '/api/v1/corrections/{id}/decision',
        versions: '/api/v1/settlements/{settlement}/versions',
        restore: '/api/v1/settlements/{settlement}/restorations',
        listTexts: '/api/v1/texts',
        decideText: '/api/v1/texts/{id}/decision',
        picture: '/api/v1/items/{id}/pages/{number}/views/{name}',
        sound: '/api/v1/items/{id}/parts/{number}/sound',
      }}
      pages={{
        ...{ home: '/', here: '/popravki', team: '/ekip' },
        ...{ town: '/grad', village: '/selo', text: '/popravka/tekst' },
      }}
      texts={{
        notYours: corrections.notYours,
        all: corrections.all,
        place: correction.place,
        changes: correction.changes,
        waiting: {
          ...ofWaiting,
          sent: correction.own.sent,
          accept: { ...common, ...ofWaiting.accept },
          decline: { ...common, ...ofWaiting.decline },
        },
        ofTexts: {
          ...ofWaiting,
          ...texts,
          names: { page: text.page.name, sound: text.sound.name },
          player: interview.player,
          sent: correction.own.sent,
          accept: { ...common, ...ofWaiting.accept, ...texts.accept },
          decline: { ...common, ...ofWaiting.decline, ...texts.decline },
        },
        versions: { ...ofVersions, restore: { ...common, ...ofVersions.restore } },
      }}
      words={{ ...correction.names, languages: settlement.languages }}
      missing={{
        loading: 'Отваряме…',
        notLoaded: 'Не се зареди.',
        again: 'Опитай пак',
        notYou: 'Не си тук.',
        signIn: 'Вход',
      }}
      language={language}
    />
  );
};

const profileWith = (...roles: OwnProfile['roles']) => ({ name: 'Ана Примерова', roles });

/** Opens the list of everything that waits. */
const openAll = async (
  corrections = waiting(),
  language: Locale = 'bg',
  texts = waitingTexts(),
) => {
  answer(200, profileWith('moderator'));
  answer(200, corrections);
  answer(200, texts);
  const shown = show(desk(language), language);
  await settled(3);
  return shown;
};

/** Opens the part about one place. */
const openPlace = async (
  corrections = waiting(),
  past = versions(),
  page = PAGE,
  language: Locale = 'bg',
) => {
  location.hash = page.place.id;
  answer(200, page);
  answer(200, corrections);
  answer(200, past);
  const shown = show(desk(language), language);
  await settled(3);
  return shown;
};

/** Waits until so many requests were sent and the page has shown what they brought. */
const settled = async (requests: number) => {
  await expect.poll(() => answers.mock.calls.length).toBe(requests);
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
};

/** What stands in the list below a heading. */
const itemsBelow = (title: string) => {
  const section = screen.getByRole('heading', { name: title }).closest('section');
  return [...(section?.querySelectorAll<HTMLElement>(':scope > ul > li') ?? [])];
};
const WAIT = 'Чакат отговор';
const ALL = 'За градовете и селата';
const TEXTS = 'За текстовете на книги, документи и записи';
const PAST = 'Как се е променяла страницата';

beforeEach(startAfresh);

describe('who may be here', () => {
  test.each(['steward', 'moderator', 'admin'] as const)(
    'somebody who is %s sees what waits',
    async (role) => {
      answer(200, profileWith(role));
      answer(200, waiting());
      answer(200, waitingTexts());
      show(desk());
      expect((await screen.findByText('Няма поправки, които чакат.')).tagName).toBe('P');
      await screen.findByText('Няма поправки на текстове, които чакат.');
      expect(addresses()).toEqual(['/api/v1/profile', '/api/v1/corrections?', '/api/v1/texts?']);
    },
  );

  test('others are told whose page it is, and nothing is asked for them', async () => {
    answer(200, profileWith('trusted'));
    show(desk());
    expect((await screen.findByText(/^Тази страница е за екипа ни и за пазителите/u)).tagName).toBe(
      'P',
    );
    expect(answers).toHaveBeenCalledTimes(1);
  });

  test('of a place too, whoever may not decide there', async () => {
    location.hash = '11';
    answer(200, { ...PAGE, canDecide: false });
    show(desk());
    await screen.findByText(/^Тази страница е за екипа ни и за пазителите/u);
    expect(answers).toHaveBeenCalledTimes(1);
  });

  test.each(['', '11'])('without a profile there is a way to sign in ("#%s")', async (hash) => {
    location.hash = hash;
    answer(401, {});
    show(desk());
    expect((await screen.findByRole('link', { name: 'Вход' })).getAttribute('href')).toBe(
      '/#Login',
    );
  });

  test.each(['', '11'])('whoever is signed out meanwhile sees that ("#%s")', async (hash) => {
    location.hash = hash;
    answer(200, hash === '' ? profileWith('admin') : PAGE);
    answer(401, {});
    answer(401, {});
    show(desk());
    await screen.findByRole('link', { name: 'Вход' });
  });

  test('before the script works nothing is there to press', () => {
    expect(renderToStaticMarkup(desk())).toBe('');
  });
});

describe('what waits', () => {
  test('says about which place it is, what would change and how that is known', async () => {
    await openAll(waiting([waits(1)]));
    const [item] = itemsBelow(ALL);
    expect(item?.textContent).toContain('Трявна (Габрово)');
    expect(item?.textContent).toContain('Изпратена на 1 декември 2026 г.');
    expect(item?.textContent).toContain('Tirevne');
    expect(item?.textContent).toContain('Откъде се знае: Разказа ми баба ми.');
    expect(screen.getByRole('link', { name: 'Трявна' }).getAttribute('href')).toBe('#11');
  });

  test('a place beyond the border has no municipality here', async () => {
    await openAll(waiting([waits(1, { place: { ...TRYAVNA, municipality: null } })]));
    expect(itemsBelow(ALL)[0]?.textContent).toMatch(/^ТрявнаИзпратена/u);
  });

  test('our team finds the account that sent it, and nobody is led to their own', async () => {
    await openAll(
      waiting([waits(1, { member: id(8) }), waits(2, { member: id(9), isYours: true })]),
    );
    const [first, second] = itemsBelow(ALL);
    const link = 'Профилът, от който е пратена';
    expect(
      within(first ?? expect.fail())
        .getByText(link)
        .getAttribute('href'),
    ).toBe(`/ekip#${id(8)}`);
    expect(second?.textContent).toContain('Тази поправка е от теб.');
    expect(second?.textContent).not.toContain(link);
  });

  test('accepting one leaves its answer in its place', async () => {
    await openAll(waiting([waits(1), waits(2)]));
    answer(200, {});
    const [first] = itemsBelow(ALL);
    within(first ?? expect.fail())
      .getByRole('button', { name: 'Приеми' })
      .click();
    const done = await screen.findByText(/^Поправката за Трявна е приета/u);
    expect(asked()).toEqual([`POST /api/v1/corrections/${id(1)}/decision`, { decision: 'accept' }]);
    expect(itemsBelow(ALL)).toHaveLength(2);
    expect(itemsBelow(ALL)[0]?.contains(done)).toBe(true);
    expect(within(itemsBelow(ALL)[0] ?? expect.fail()).queryByRole('button')).toBeNull();
  });

  test('the answer is read out at once', async () => {
    await openAll(waiting([waits(1)]));
    answer(200, {});
    const moved = focusWhen(() => screen.queryByText(/е приета/u) !== null);
    press('Приеми');
    await screen.findByText(/е приета/u);
    expect((await moved)?.textContent).toMatch(/^Поправката за Трявна е приета/u);
  });

  test('declining needs a reason', async () => {
    await openAll(waiting([waits(1)]));
    fill('Защо не може да се приеме', 'Каза, че е 7523169263 и пита');
    press('Откажи');
    expect(await screen.findByText('Напиши причината, без ЕГН.')).toBeTruthy();
    expect(answers).toHaveBeenCalledTimes(3);
    fill('Защо не може да се приеме', 'Това е името на съседното село.');
    answer(200, {});
    press('Откажи');
    await screen.findByText(/^Поправката за Трявна е отказана/u);
    expect(asked()).toEqual([
      `POST /api/v1/corrections/${id(1)}/decision`,
      { decision: 'decline', reason: 'Това е името на съседното село.' },
    ]);
  });

  test('what no longer fits the page can only be declined', async () => {
    await openAll(waiting([waits(1, { fits: false })]));
    expect(screen.queryByRole('button', { name: 'Приеми' })).toBeNull();
    expect(screen.getByText(/^Страницата вече не казва това/u).tagName).toBe('P');
    expect(screen.getByRole('button', { name: 'Откажи' }).tagName).toBe('BUTTON');
  });

  test('an answer that comes too late says so', async () => {
    await openAll(waiting([waits(1)]));
    answer(409, {});
    press('Приеми');
    await expect.poll(alert).toMatch(/^Междувременно друг е отговорил/u);
  });

  test('a long list goes on after the last one', async () => {
    await openAll(waiting([waits(1)], id(1)));
    answer(200, waiting([waits(2)]));
    press('Покажи още');
    await expect.poll(() => itemsBelow(ALL)).toHaveLength(2);
    expect(addresses().at(-1)).toBe(`/api/v1/corrections?&after=${id(1)}`);
  });
});

describe('the texts that wait', () => {
  const openTexts = (...corrections: TextCorrection[]) =>
    openAll(waiting(), 'bg', waitingTexts(corrections));
  const first = () => within(itemsBelow(TEXTS)[0] ?? expect.fail());

  test('say on which page which lines would change', async () => {
    await openTexts(textWaits(1));
    const [item] = itemsBelow(TEXTS);
    expect(item?.textContent).toMatch(
      /^Песни от нашия край, страница 12Изпратена на 2 декември 2026 г\./u,
    );
    expect(item?.querySelector('del')?.textContent).toBe('огъ нашия край');
    expect(item?.querySelector('ins')?.textContent).toBe('отъ нашия край');
    expect(item?.textContent).not.toContain('проверил всеки ред');
    const link = first().getByRole('link', { name: 'Песни от нашия край, страница 12' });
    expect(link.getAttribute('href')).toBe(`/popravka/tekst#${BOOK.id}/12`);
  });

  test('show the picture of the page to whoever opens it', async () => {
    await openTexts(textWaits(1));
    const picture = itemsBelow(TEXTS)[0]?.querySelector('details img');
    expect(picture?.getAttribute('src')).toBe(`/api/v1/items/${BOOK.id}/pages/12/views/medium`);
    expect(picture?.getAttribute('loading')).toBe('lazy');
    expect(picture?.getAttribute('alt')).toBe('Песни от нашия край, страница 12');
  });

  test('can be heard instead if they are from a recording', async () => {
    await openTexts(textWaits(1, { sound: { part: 2, seconds: 700, from: 600, to: 700 } }));
    const [first] = itemsBelow(TEXTS);
    expect(first?.querySelector('img')).toBeNull();
    unfold('Чуй записа');
    const name = 'Песни от нашия край, част 2, от 10:00 до 11:40';
    expect(screen.getByRole('link', { name })).toBeTruthy();
    const player = within(await screen.findByRole('group', { name }));
    expect(player.getByRole('slider').getAttribute('aria-valuetext')).toBe('10:00 от 11:40');
    expect(first?.querySelector('audio')?.getAttribute('src')).toBe(
      `/api/v1/items/${id(7)}/parts/2/sound`,
    );
  });

  test('say whether all of the page was compared, and from whom it is', async () => {
    await openTexts(
      textWaits(1, { isWhole: true, changes: [], member: id(8) }),
      textWaits(2, { member: id(9), isYours: true }),
    );
    const [one, two] = itemsBelow(TEXTS);
    expect(one?.textContent).toContain('е проверил всеки ред');
    const link = first().getByRole('link', { name: 'Профилът, от който е пратена' });
    expect(link.getAttribute('href')).toBe(`/ekip#${id(8)}`);
    expect(two?.textContent).toContain('Тази поправка е от теб.');
    expect(two?.textContent).not.toContain('Профилът, от който');
  });

  test('are accepted in their place', async () => {
    await openTexts(textWaits(1), textWaits(2));
    answer(200, {});
    first().getByRole('button', { name: 'Приеми' }).click();
    const done = await screen.findByText(
      'Поправката за Песни от нашия край, страница 12 е приета. Текстът вече е поправен.',
    );
    expect(asked()).toEqual([`POST /api/v1/texts/${id(1)}/decision`, { decision: 'accept' }]);
    expect(itemsBelow(TEXTS)[0]?.contains(done)).toBe(true);
    expect(itemsBelow(TEXTS)).toHaveLength(2);
  });

  test('can only be declined when somebody has changed the same lines', async () => {
    await openTexts(textWaits(1, { fits: false }));
    expect(first().queryByRole('button', { name: 'Приеми' })).toBeNull();
    expect(first().getByText(/^Някой вече е сменил същите редове/u).tagName).toBe('P');
    fill('Защо не може да се приеме', 'Вече е поправено другояче.');
    answer(200, {});
    press('Откажи');
    await screen.findByText(/вижда причината в „Моите записи“ и когато отвори същата страница/u);
    expect(asked()).toEqual([
      `POST /api/v1/texts/${id(1)}/decision`,
      { decision: 'decline', reason: 'Вече е поправено другояче.' },
    ]);
  });

  test('go on after the last one', async () => {
    await openAll(waiting(), 'bg', waitingTexts([textWaits(1)], id(1)));
    answer(200, waitingTexts([textWaits(2)]));
    press('Покажи още');
    await expect.poll(() => itemsBelow(TEXTS)).toHaveLength(2);
    expect(addresses().at(-1)).toBe(`/api/v1/texts?&after=${id(1)}`);
  });
});

describe('one place', () => {
  test('has the ways to its page and to everything that waits', async () => {
    await openPlace(waiting([waits(1)]));
    expect(addresses()).toEqual([
      '/api/v1/settlements/11/content',
      '/api/v1/corrections?settlement=11',
      '/api/v1/settlements/11/versions?',
    ]);
    const page = screen.getByRole('link', { name: 'Страницата на Трявна' });
    expect(page.getAttribute('href')).toBe('/grad/11');
    expect(page.closest('p')?.textContent).toContain('(Габрово)');
    const all = screen.getByRole('link', { name: 'Всички поправки, които чакат' });
    expect(all.getAttribute('href')).toBe('/popravki');
    // The page has said already which place it is.
    expect(itemsBelow(WAIT)[0]?.textContent).toMatch(/^Изпратена на/u);
  });

  test('a village has its page elsewhere', async () => {
    const place = { ...TRYAVNA, id: '12', kind: 'village', municipality: null } as const;
    await openPlace(waiting(), versions(), { ...PAGE, place });
    const page = screen.getByRole('link', { name: 'Страницата на Трявна' });
    expect(page.getAttribute('href')).toBe('/selo/12');
    expect(page.closest('p')?.textContent).toBe('Страницата на Трявна');
    expect(screen.getByText('Страницата още не е променяна.').tagName).toBe('P');
  });

  test('an accepted correction is a new version', async () => {
    await openPlace(waiting([waits(1)]), versions([THIRD, SECOND, FIRST]));
    answer(200, {});
    answer(200, { ...PAGE, version: 4, facts: SECOND.facts });
    answer(200, versions([{ ...SECOND, number: 4 }, THIRD, SECOND, FIRST]));
    press('Приеми');
    await screen.findByText('Версия 4, сега на страницата');
    expect(screen.getByText(/^Поправката за Трявна е приета/u).tagName).not.toBe('BUTTON');
    expect(addresses().slice(4)).toEqual([
      '/api/v1/settlements/11/content',
      '/api/v1/settlements/11/versions?',
    ]);
  });
});

describe('the versions of a page', () => {
  test('say when and why each was made, and what it changed', async () => {
    await openPlace(waiting(), versions([THIRD, SECOND, FIRST]));
    const [third, second, first] = itemsBelow(PAST).map((item) => item.textContent);
    expect(third).toMatch(/^Версия 3, сега на страницатаОт 25 ноември 2026 г\./u);
    expect(third).toContain('Върната е версия 1.');
    expect(second).toMatch(/^Версия 2От 20 ноември 2026 г\..*Tirevne/u);
    expect(second).toContain('Откъде се знае: Пише го в стар тефтер.');
    expect(first).toBe('Версия 1От 1 ноември 2026 г.Така беше преди първата поправка.');
  });

  test('only one that says something else can be brought back', async () => {
    await openPlace(waiting(), versions([THIRD, SECOND, FIRST]));
    const offers = itemsBelow(PAST).map((item) => item.querySelector('details') !== null);
    expect(offers).toEqual([false, true, false]);
  });

  test('one action brings a version back, and the page says so', async () => {
    await openPlace(waiting(), versions([THIRD, SECOND, FIRST]));
    const offer = itemsBelow(PAST)[1]?.querySelector('details') ?? expect.fail();
    expect(offer.querySelector('summary')?.textContent).toBe('Върни версия 2');
    expect(offer.querySelector('ins')?.textContent).toContain('Tirevne');
    const restoring = within(offer).getByRole('form', { name: 'Връщане на версия 2' });
    answer(200, {});
    answer(200, waiting([waits(1, { fits: false })]));
    answer(200, { ...PAGE, version: 4, facts: SECOND.facts });
    answer(200, versions([{ ...SECOND, number: 4, source: null, restored: 2 }, THIRD, SECOND]));
    within(restoring).getByRole('button').click();
    await expect.poll(() => answers.mock.calls.length).toBeGreaterThan(3);
    const [, sent] = answers.mock.calls[3] ?? [];
    expect(addresses()[3]).toBe('/api/v1/settlements/11/restorations');
    expect(JSON.parse(sent?.body as string)).toEqual({ number: 2, version: 3 });
    await settled(7);
    expect(document.activeElement?.textContent).toMatch(
      /^Страницата отново казва каквото във версия 2/u,
    );
  });

  test('the last one that is there waits for the one before it', async () => {
    await openPlace(waiting(), versions([THIRD, SECOND], 2));
    expect(itemsBelow(PAST)).toHaveLength(1);
    answer(200, versions([FIRST]));
    press('Покажи по-старите');
    await expect.poll(() => itemsBelow(PAST)).toHaveLength(3);
    expect(addresses().at(-1)).toBe('/api/v1/settlements/11/versions?&before=2');
    expect(itemsBelow(PAST)[1]?.textContent).toContain('Tirevne');
  });

  test('whoever is signed out while bringing one back sees that', async () => {
    await openPlace(waiting(), versions([THIRD, SECOND, FIRST]));
    answer(401, {});
    press('Върни я');
    await screen.findByRole('link', { name: 'Вход' });
  });
});

test.each(['bg', 'en'] as const)('nobody is left out (%s)', async (language) => {
  const { container } = await openPlace(
    waiting([waits(1, { member: id(8) }), waits(2, { fits: false, isYours: true })]),
    versions([THIRD, SECOND, FIRST]),
    PAGE,
    language,
  );
  expect(await accessibilityProblems(container)).toEqual([]);
});
