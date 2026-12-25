// @vitest-environment jsdom
import type { OpenedPlacePage, OwnCorrections } from '@rodnapamet/contracts';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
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
} from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import { MESSAGES } from '../i18n/messages.ts';
import type { Locale } from '../i18n/routing.ts';
import { Correction } from './Correction.tsx';

const TRYAVNA: OpenedPlacePage = {
  place: { id: '11', name: 'Трявна', kind: 'town', municipality: 'Община Трявна' },
  language: null,
  version: 3,
  facts: {
    ours: null,
    point: { latitude: 42.866_712, longitude: 25.483_345 },
    names: [
      {
        name: 'Тревненци',
        kind: 'former',
        language: 'bg',
        since: null,
        until: 1934,
        source: 'geonames',
      },
      {
        name: 'Tirevne',
        kind: 'foreign',
        language: 'tr',
        since: null,
        until: null,
        source: 'wikidata',
      },
    ],
    history: null,
  },
  canDecide: false,
};
const OHRID: OpenedPlacePage = {
  place: { id: '10000', name: 'Охрид', kind: 'town', municipality: null },
  language: 'mk',
  version: 1,
  facts: { ours: 'Охрид', point: null, names: [], history: null },
  canDecide: false,
};

type Own = OwnCorrections['corrections'][number];
const SENT: Own = {
  id: '0197f1f0-0000-7000-8000-000000000001',
  place: { id: '11', name: 'Трявна', kind: 'town', municipality: 'Община Трявна' },
  sentAt: '2026-12-01T10:00:00.000Z',
  changes: {},
  source: 'Разказа ми баба ми.',
  state: 'waiting',
  decidedAt: null,
  reason: null,
};
const own = (corrections: Own[] = [], next: string | null = null) => ({ corrections, next });

const correction = (language: Locale = 'bg') => {
  const { form, changes, own, names, choose, toChoose, place, decide, done } =
    MESSAGES[language].correction;
  return (
    <Correction
      paths={{
        open: '/api/v1/settlements/{settlement}/content',
        suggest: '/api/v1/settlements/{settlement}/corrections',
        own: '/api/v1/account/corrections',
      }}
      pages={{ home: '/', places: '/mesta', decide: '/popravki', town: '/grad', village: '/selo' }}
      texts={{ choose, toChoose, place, decide, done, form, changes, own }}
      words={{ ...names, languages: MESSAGES[language].settlement.languages }}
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

/** Opens the page of a place for somebody who has suggested these corrections. */
const open = async (page = TRYAVNA, corrections = own(), language: Locale = 'bg') => {
  location.hash = page.place.id;
  answer(200, page);
  answer(200, corrections);
  const shown = show(correction(language), language);
  await screen.findByRole('form');
  await waitFor(() => {
    expect(answers).toHaveBeenCalledTimes(2);
  });
  return shown;
};

const SOURCE = 'Откъде знаеш, че е така?';
const send = (source = 'Разказа ми баба ми.') => {
  fill(SOURCE, source);
  press('Изпрати');
};
const nameOf = (id: number) => document.querySelector<HTMLInputElement>(`[name="name-${id}"]`);

beforeEach(startAfresh);

describe('which place it is about', () => {
  test('whoever may decide there finds the way to the corrections that wait', async () => {
    await open({ ...TRYAVNA, canDecide: true });
    const link = screen.getByRole('link', { name: 'Поправките, които чакат, и по-старите версии' });
    expect(link.getAttribute('href')).toBe('/popravki#11');
  });

  test('others are not shown that way', async () => {
    await open();
    expect(screen.queryByRole('link', { name: /които чакат/u })).toBeNull();
  });

  test('without a place, people choose one first', () => {
    show(correction());
    expect(screen.getByRole('link').getAttribute('href')).toBe('/mesta');
    expect(answers).not.toHaveBeenCalled();
  });

  test('something else behind the "#" is no place', () => {
    location.hash = '11-tryavna';
    show(correction());
    expect(screen.getByText('Първо избери мястото, за което знаеш нещо.')).toBeDefined();
  });

  test('before the script works, nothing here can be pressed', () => {
    expect(renderToStaticMarkup(correction())).toBe('');
  });

  test('a link leads back to its page', async () => {
    const { container } = await open();
    const link = screen.getByRole('link', { name: 'Страницата на Трявна' });
    expect(link.getAttribute('href')).toBe('/grad/11');
    expect(link.parentElement?.textContent).toBe('Страницата на Трявна (Община Трявна)');
    expect(addresses()).toEqual([
      '/api/v1/settlements/11/content',
      '/api/v1/account/corrections?settlement=11',
    ]);
    expect(await accessibilityProblems(container)).toEqual([]);
  });

  test('a village has its page in another folder, and not each place a municipality', async () => {
    await open({ ...OHRID, place: { ...OHRID.place, kind: 'village' } });
    const link = screen.getByRole('link', { name: 'Страницата на Охрид' });
    expect(link.getAttribute('href')).toBe('/selo/10000');
    expect(link.parentElement?.textContent).toBe('Страницата на Охрид');
  });

  test('another number in the address opens another place', async () => {
    await open();
    answer(200, OHRID);
    answer(200, own());
    location.hash = '10000';
    fireEvent(window, new Event('hashchange'));
    expect(await screen.findByRole('link', { name: 'Страницата на Охрид' })).toBeDefined();
  });

  test('whoever may not suggest anything, or is not signed in, reads why', async () => {
    location.hash = '11';
    answer(403);
    show(correction());
    expect(await alert()).toBe('Не се зареди.');
    answer(401);
    press('Опитай пак');
    expect(await screen.findByText('Не си тук.')).toBeDefined();
  });
});

describe('the names', () => {
  test('each says what it is, and can be crossed out and brought back', async () => {
    await open();
    const [former, turkish] = screen.getAllByRole('listitem');
    expect(former?.textContent).toContain('ТревненциПо-старо име, до 1934');
    expect(turkish?.textContent).toContain('TirevneИме на турски');
    press('Махни: Тревненци');
    expect(former?.querySelector('del')?.textContent).toBe('Тревненци');
    expect(former?.textContent).toContain('Ще го няма, ако приемем поправката');
    press('Върни: Тревненци');
    expect(former?.querySelector('del')).toBeNull();
    press('Махни: Тревненци');
    answer(200);
    send();
    await screen.findByText(/^Благодарим!/u);
    expect(answers.mock.calls[2]?.[0]).toBe('/api/v1/settlements/11/corrections');
    expect(JSON.parse(answers.mock.calls[2]?.[1]?.body as string)).toMatchObject({
      version: 3,
      facts: { names: [{ name: 'Tirevne' }] },
      source: 'Разказа ми баба ми.',
    });
  });

  test('the focus goes into the fields of a name, and back to its line', async () => {
    await open();
    let focused = focusWhen(() => nameOf(0));
    press('Промени: Тревненци');
    expect(await focused).toBe(nameOf(0));
    expect(nameOf(0)?.value).toBe('Тревненци');
    expect(screen.getByLabelText<HTMLSelectElement>('Какво име е това?').value).toBe('former bg');
    const line = () => screen.queryByRole('button', { name: 'Промени: Тревненци' });
    focused = focusWhen(line);
    press('Откажи');
    expect(await focused).toBe(line());
    // It takes the focus only then: crossing something else out leaves it where it is.
    press('Махни: Tirevne');
    expect(document.activeElement).toBe(line());
  });

  test('a name can be added, or not after all', async () => {
    await open(OHRID);
    expect(screen.getByText('Още няма други имена.')).toBeDefined();
    const focused = focusWhen(() => nameOf(1));
    press('Добави име');
    expect(await focused).toBe(nameOf(1));
    const choices = within(screen.getByLabelText('Какво име е това?')).getAllByRole('option');
    expect(choices.map((choice) => choice.textContent)).toContain('Местно име в Северна Македония');
    press('Откажи');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Добави име' }));
    expect(screen.getByText('Още няма други имена.')).toBeDefined();
  });

  test('there is a limit to them', async () => {
    const [name] = TRYAVNA.facts.names;
    const names = Array.from({ length: 30 }, (_, at) => ({
      ...(name ?? expect.fail()),
      name: `Село ${'и'.repeat(at + 1)}`,
    }));
    await open({ ...TRYAVNA, facts: { ...TRYAVNA.facts, names } });
    expect(screen.queryByRole('button', { name: 'Добави име' })).toBeNull();
    press('Махни: Село и');
    expect(screen.getByRole('button', { name: 'Добави име' })).toBeDefined();
  });
});

describe('sending', () => {
  test('the Bulgarian name of a place abroad can be corrected', async () => {
    await open(OHRID);
    fill('Името на български', 'Охрида');
    answer(200);
    send();
    await screen.findByText(/^Благодарим!/u);
    expect(JSON.parse(answers.mock.calls[2]?.[1]?.body as string)).toMatchObject({
      facts: { ours: 'Охрида', point: null, names: [], history: null },
    });
  });

  test('in Bulgaria the name comes from the register', async () => {
    await open();
    expect(screen.queryByLabelText('Името на български')).toBeNull();
  });

  test('a place that members added has its name from them', async () => {
    await open({ ...TRYAVNA, facts: { ...TRYAVNA.facts, ours: 'Долна махала' } });
    expect(screen.getByLabelText('Името на български')).toHaveProperty('value', 'Долна махала');
  });

  test('a mistake is shown at its field, and nothing is sent', async () => {
    await open();
    press('Добави име');
    fill('Име', 'Trevna');
    send();
    expect(nameOf(2)?.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(nameOf(2));
    expect(answers).toHaveBeenCalledTimes(2);
  });

  test('the server says what is wrong with a new name', async () => {
    await open();
    press('Махни: Тревненци');
    press('Добави име');
    fill('Име', 'Тревна');
    answer(400, { error: { code: 'bad_request', fields: ['body.facts.names.1.name'] } });
    send();
    await waitFor(() => {
      expect(nameOf(2)?.getAttribute('aria-invalid')).toBe('true');
    });
  });

  test.each([
    ['body.facts', 'Още няма нищо променено.'],
    ['body.facts.names', 'Някои от имената не може да стоят заедно. Прегледай ги пак.'],
  ])('the server says that something is wrong with %s', async (field, words) => {
    await open();
    answer(400, { error: { code: 'bad_request', fields: [field] } });
    send();
    expect(await alert()).toBe(words);
  });

  test('somebody else was faster', async () => {
    await open();
    answer(409, { error: { code: 'conflict' } });
    send();
    expect(await alert()).toMatch(/^Докато пишеше, някой промени страницата\./u);
  });

  test('nobody is signed in any more', async () => {
    await open();
    answer(401);
    send();
    expect(await screen.findByText('Не си тук.')).toBeDefined();
  });

  test('afterwards the form is as before, and the correction is among those that wait', async () => {
    await open();
    press('Махни: Тревненци');
    answer(200);
    answer(200, own([SENT]));
    const thanks = () => screen.queryByText(/^Благодарим!/u);
    const focused = focusWhen(thanks);
    send();
    expect((await focused)?.textContent).toMatch(/^Благодарим!/u);
    expect(await screen.findByText('Чака отговор')).toBeDefined();
    expect(asked()).toEqual(['GET /api/v1/account/corrections?settlement=11']);
    expect(screen.getByRole('button', { name: 'Махни: Тревненци' })).toBeDefined();
    expect(screen.getByLabelText<HTMLInputElement>(SOURCE).value).toBe('');
  });
});

describe('what somebody suggested before', () => {
  test('each part as it was and as it would be, with the answer', async () => {
    const [former] = TRYAVNA.facts.names;
    const history = { text: 'Градът на майсторите резбари.', source: 'Летопис' };
    await open(
      TRYAVNA,
      own([
        {
          ...SENT,
          state: 'declined',
          decidedAt: '2026-12-03T10:00:00.000Z',
          reason: 'Не намерихме това име в книгата.',
          changes: {
            ours: { before: 'Охрид', after: 'Охрида' },
            names: [
              { before: null, after: former ?? null },
              { before: former ?? null, after: null },
            ],
            history: { before: history, after: null },
            point: { before: null, after: { latitude: 42.5, longitude: 25.25 } },
          },
        },
        {
          ...SENT,
          id: '0197f1f0-0000-7000-8000-000000000002',
          changes: {
            history: { before: null, after: history },
            point: { before: { latitude: 42.5, longitude: 25.25 }, after: null },
          },
        },
      ]),
    );
    const part = (await screen.findByText('Твоите поправки за това място')).closest('section');
    const [declined, waiting] = within(part ?? expect.fail()).getAllByRole('listitem');
    const parts = (of: HTMLElement | undefined, name: string) =>
      [...(of?.querySelectorAll(name) ?? [])].map((each) => each.textContent);
    expect(parts(declined, 'b')).toEqual(['Отказана на 3 декември 2026 г.']);
    expect(parts(declined, 'dt')).toEqual(['Името на български', 'Имена', 'История', 'На картата']);
    expect(parts(declined, 'del')).toEqual([
      'Охрид',
      'Тревненци (по-старо име, до 1934)',
      'Градът на майсторите резбари. (Летопис)',
    ]);
    expect(parts(declined, 'ins')).toEqual([
      'Охрида',
      'Тревненци (по-старо име, до 1934)',
      '42.5000, 25.2500',
    ]);
    expect(declined?.textContent).toContain('Изпратена на 1 декември 2026 г.');
    expect(declined?.textContent).toContain('Отговорът ни: Не намерихме това име в книгата.');
    expect(parts(waiting, 'b')).toEqual(['Чака отговор']);
    expect(parts(waiting, 'dt')).toEqual(['История', 'На картата']);
    expect(waiting?.textContent).toContain('Знаеш го от: Разказа ми баба ми.');
    expect(waiting?.textContent).not.toContain('Отговорът ни');
  });

  test('older ones come one part at a time', async () => {
    await open(TRYAVNA, own([SENT], SENT.id));
    answer(200, own([{ ...SENT, id: '0197f1f0-0000-7000-8000-000000000003', state: 'accepted' }]));
    fireEvent.click(await screen.findByRole('button', { name: 'Покажи по-старите' }));
    expect(await screen.findByText(/^Приета на/u)).toBeDefined();
    expect(addresses().at(-1)).toBe(`/api/v1/account/corrections?settlement=11&after=${SENT.id}`);
  });

  test('most people have none, and read nothing about it', async () => {
    await open();
    await waitFor(() => {
      expect(screen.queryByText('Твоите поправки за това място')).toBeNull();
    });
  });
});

test('in English', async () => {
  await open(OHRID, own([SENT]), 'en');
  expect(screen.getByRole('link', { name: 'The page of Охрид' })).toBeDefined();
  expect(await screen.findByText('Sent on December 1, 2026')).toBeDefined();
});
