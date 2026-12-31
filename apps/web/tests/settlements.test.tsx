// @vitest-environment jsdom
import { newMember, testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { PLANTERS, plantAreas } from '@rodnapamet/db/testing/planters';
import { cleanup, screen, within } from '@testing-library/react';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { at, linkOf, pages, written } from './area-pages.ts';
import { useDatabase } from './connect.ts';
import { show } from './show.tsx';

let database: TestDatabase;

beforeEach(async () => {
  vi.resetModules();
  database = await testDatabase();
  await plantAreas(database);
  await database.admin.query(`
    INSERT INTO settlement_name
      (settlement, language, name, kind, since, until, source, sound) VALUES
      ('10001', 'bg', 'Загоричани', 'present', NULL, NULL, 'geonames', 'x'),
      ('10001', 'el', 'Βασιλειάς', 'present', NULL, NULL, 'wikidata', 'x'),
      ('10001', 'el', 'Ζαγορίτσανη', 'former', NULL, 1928, 'wikidata', 'x'),
      ('10001', 'tr', 'Zagoriçani', 'foreign', NULL, NULL, 'wikidata', 'x'),
      ('10000', 'bg', 'Лихнида', 'former', NULL, 1900, 'wikidata', 'x'),
      ('10000', 'bg', 'Охрид', 'present', 1900, NULL, 'geonames', 'x'),
      ('12', 'bg', 'Белица', 'present', NULL, NULL, 'register', 'x')`);
  useDatabase(database);
});

/** Opens the page of a settlement in place of the one before. */
async function open(kind: 'town' | 'village', settlement: string, locale: 'bg' | 'en' = 'bg') {
  cleanup();
  const page = await pages[kind]();
  show(await page.default(await at(locale, settlement)), locale);
}

const titleOf = async (kind: 'town' | 'village', settlement: string, locale = 'bg') => {
  const page = await pages[kind]();
  return (await page.generateMetadata(await at(locale, settlement))).title;
};

const table = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.children].map(({ textContent }) => textContent));

it('says of a village nobody has written about what there is, and asks for the rest', async () => {
  await open('village', 'belitsa-12');
  expect(written()).toEqual([
    'Белица',
    'Село в община Трявна, област Габрово',
    'Знаем къде е. Останалото знаете вие.',
    'Архивът още си няма пазител. Ако това място ви е скъпо, може да сте вие.',
    'Архив',
    'Тук още няма нито един спомен',
    'Една снимка от скрина е достатъчна, за да започне този архив. Ако пазите нещо друго или искате да попитате нещо, пишете ни.',
    'История',
    'Помните ли по-старо име?',
    'Добавете го заедно с това откъде го знаете.',
    'Наоколо',
    'Трявна3 км',
    'Пустото8 км',
    'Соколски манастир14 км',
    'Загоричани425 км',
    'Охрид436 км',
  ]);
});

it('leads from its empty archive to where photographs for it are given', async () => {
  const wayOf = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
  await open('village', 'belitsa-12');
  expect(wayOf('Добавете снимка')).toBe('/prinos#12');
  await open('village', 'belitsa-12', 'en');
  expect(wayOf('Add a photo')).toBe('/en/contribute#12');
});

describe('whoever looks after its archive', () => {
  /** Makes somebody the steward of Белица, with this name on its page. */
  const appoint = async (shownAs: string | null) => {
    const member = newMember();
    await PLANTERS['member']?.(database, member);
    await database.admin.query(`INSERT INTO profile (member_id, name) VALUES ($1, 'Някой')`, [
      member.id,
    ]);
    await database.admin.query(
      `INSERT INTO role_grant (id, member_id, role, settlement, granted_at, shown_as)
         VALUES ($1, $2, 'steward', '12', now() - interval '1 day', $3)`,
      [randomUUID(), member.id, shownAs],
    );
  };
  const about = () => document.querySelector('p[class*="steward"]')?.textContent;

  it('is looked for as long as there is nobody', async () => {
    await open('village', 'belitsa-12');
    expect(linkOf('може да сте вие')).toBe('/pazitel#12');
    await open('village', 'belitsa-12', 'en');
    expect(about()).toBe(
      'The archive has no steward yet. If this place is dear to you, it could be you.',
    );
    expect(linkOf('it could be you')).toBe('/en/steward#12');
  });

  it('is not named unless they want it', async () => {
    await appoint(null);
    await open('village', 'belitsa-12');
    expect(about()).toBe('Архивът си има пазител. Може да помагате и вие.');
    expect(linkOf('Може да помагате и вие')).toBe('/pazitel#12');
  });

  it('is named as they asked, the ones without a name aside', async () => {
    await appoint('Донка Примерова, учителка');
    await appoint(null);
    await open('village', 'belitsa-12');
    expect(about()).toBe('За архива се грижи Донка Примерова, учителка. Може да помагате и вие.');
  });

  it('can be several people', async () => {
    await appoint('Донка Примерова');
    await appoint('Ангел <b>Примеров</b>');
    await open('village', 'belitsa-12');
    expect(about()).toMatch(/^За архива се грижат .+ и .+\. Може/u);
    expect(about()).toContain('Ангел <b>Примеров</b>');
  });
});

it('leads to its municipality, its region and the closest places', async () => {
  await open('village', 'belitsa-12');
  expect(linkOf('община Трявна')).toBe('/oblast/gabrovo/tryavna');
  expect(linkOf('област Габрово')).toBe('/oblast/gabrovo');
  const closest = within(screen.getByRole('list', { name: 'Най-близките селища' }));
  expect(closest.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/grad/tryavna-11',
    '/selo/pustoto-13',
    '/selo/sokolski-manastir-14',
    '/selo/zagorichani-10001',
    '/grad/ohrid-10000',
  ]);
});

it('shows the names through time, and who they come from', async () => {
  await open('village', 'zagorichani-10001');
  expect(table()).toEqual([
    ['Днес', 'Загоричани'],
    ['Днес, на гръцки', 'Βασιλειάς'],
    ['До 1928, на гръцки', 'Ζαγορίτσανη'],
    ['На турски', 'Zagoriçani'],
  ]);
  expect(written().at(-8)).toMatch(
    /^Имената са от GeoNames \(CC BY 4\.0\), Уикиданни и от членове на сайта/u,
  );
  expect(written().at(-7)).toBe('Знаете нещо повече или виждате грешка? Предложете поправка.');
  expect(linkOf('Предложете поправка')).toBe('/popravka#10001');
  expect(written()).toContain('Днес това селище вече го няма. Остава онова, което помните вие.');
});

it('shows the history that members have written, and where they know it from', async () => {
  await database.admin.query(`
    UPDATE settlement SET history = E'Белица е на склона.\n\nТук са живели строители.',
      history_source = 'Разказ на Донка Примерова' WHERE id = '12'`);
  await open('village', 'belitsa-12');
  const all = written();
  expect(all.slice(all.indexOf('История'), all.indexOf('Наоколо'))).toEqual([
    'История',
    'Белица е на склона.',
    'Тук са живели строители.',
    'Откъде го знаем: Разказ на Донка Примерова',
    'Знаете нещо повече или виждате грешка? Предложете поправка.',
  ]);
  // It would no longer be true that everything else is known to the reader alone.
  expect(all[2]).toMatch(/^Архивът още си няма пазител/u);
});

it('asks for a former name where nobody knows one', async () => {
  await open('village', 'belitsa-12', 'en');
  expect(linkOf('Suggest a correction')).toBe('/en/correction#12');
});

it('writes Bulgarian names in Latin letters as well for English readers', async () => {
  await open('town', 'ohrid-10000', 'en');
  expect(table()).toEqual([
    ['Until 1900', 'Lihnida (Лихнида)'],
    ['Since 1900', 'Ohrid (Охрид)'],
  ]);
  expect(written()).toContain('Town in Ohrid municipality, Macedonia');
  expect(written()).toContain('We know where it is and what it was called. You know the rest.');
});

it('marks the place on the map of its region or land', async () => {
  await open('village', 'belitsa-12');
  const map = screen.getByRole('img', { name: /с отбелязано място: Белица$/u });
  expect(map.getAttribute('src')).toBe('/map/still/region/gabrovo.svg');
});

it('has neither a mark nor neighbours when nobody knows where a place was', async () => {
  await database.admin.query(
    `UPDATE settlement SET latitude = NULL, longitude = NULL WHERE id = '13'`,
  );
  await open('village', 'pustoto-13');
  expect(screen.getByRole('img', { name: 'Карта: Област Габрово и селищата там' })).toBeTruthy();
  expect(screen.queryByRole('list', { name: 'Най-близките селища' })).toBeNull();
  await open('village', 'belitsa-12');
  expect(screen.queryByRole('link', { name: 'Пустото' })).toBeNull();
});

describe('its title', () => {
  it.each([
    ['village', 'belitsa-12', 'bg', 'Белица, село в община Трявна, област Габрово'],
    ['village', 'belitsa-12', 'en', 'Belitsa, village in Tryavna municipality, Gabrovo region'],
    ['town', 'ohrid-10000', 'bg', 'Охрид, град в община Охрид, Македония'],
    [
      'village',
      'zagorichani-10001',
      'bg',
      'Загоричани, някогашно селище в община Костур, Македония',
    ],
  ] as const)('of the %s %s in %s is "%s"', async (kind, settlement, locale, title) => {
    expect(await titleOf(kind, settlement, locale)).toBe(title);
  });
});
