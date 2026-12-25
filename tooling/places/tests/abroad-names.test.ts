import type { CatalogueAbroad, CountryAbroad } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import type { AnswerAboutName } from '../src/abroad/answers.ts';
import { makeNamesAbroad } from '../src/abroad/names.ts';

type Told = Omit<AnswerAboutName, 'wikidata'>;
const told = (
  language: AnswerAboutName['language'],
  name: string,
  from: AnswerAboutName['from'] = 'label',
  years: Pick<AnswerAboutName, 'since' | 'until'> = {},
): Told => ({ language, name, from, ...years });

const catalogueOf = (
  country: CountryAbroad,
  kind: 'town' | 'village',
  ...names: readonly string[]
): CatalogueAbroad => ({
  validOn: '2026-12-25',
  lands: [{ id: 'makedoniya', name: 'Македония', nameLatin: 'Macedonia' }],
  areas: [{ id: 'Q1', country, land: 'makedoniya', name: 'Костур', nameLatin: 'Kostur' }],
  settlements: names.map((name, at) => ({
    ...{ id: 10_000 + at, wikidata: `Q${100 + at}`, name, nameLatin: 'Name', kind },
    ...{ area: 'Q1', latitude: 40.5, longitude: 21.4 + at / 10, status: 'existing' },
  })),
});

/** The names of one place, as "language kind name since-until". */
function namesOf(
  country: CountryAbroad,
  name: string,
  answers: readonly Told[],
  {
    mistakes = {},
    moreNames = {},
    others = [],
    kind = 'village',
  }: {
    mistakes?: Record<string, string[]>;
    moreNames?: Record<string, string[]>;
    others?: string[];
    kind?: 'town' | 'village';
  } = {},
): string[] {
  const all = answers.map((one) => ({ wikidata: 'Q100', ...one }));
  const catalogue = catalogueOf(country, kind, name, ...others);
  return makeNamesAbroad(all, catalogue, { mistakes, moreNames }).map((one) => {
    const years = one.since || one.until ? ` ${one.since ?? ''}-${one.until ?? ''}` : '';
    const source = one.source === 'wikidata' ? '' : ` (${one.source})`;
    return `${one.language} ${one.kind} ${one.name}${years}${source}`;
  });
}

describe('makeNamesAbroad', () => {
  it('finds the present name of the state, the older ones, and other spellings', () => {
    const answers = [
      told('el', 'Βασιλειάδα Καστοριάς'),
      told('el', 'Ζαγορίτσανη', 'official', { until: 1928 }),
      told('el', 'Βασιλειάδα', 'alias'),
      told('bg', 'Загоричани'),
      told('bg', 'Загоричане', 'alias'),
      // Whoever writes it is found through the Greek name, which sounds the same.
      told('bg', 'Василиада', 'alias'),
    ];
    expect(namesOf('GR', 'Загоричани', answers)).toEqual([
      'bg spelling Загоричане',
      'el present Βασιλειάδα',
      'el former Ζαγορίτσανη -1928',
    ]);
  });

  it('takes the title before the native and the official name, unless that is the title without a word', () => {
    const official = told('el', 'Κωσταράζιον', 'official', { since: 1940 });
    const native = told('el', 'Κωσταράζι', 'native');
    expect(namesOf('GR', 'Косинец', [official, native])).toContain('el present Κωσταράζι');
    expect(namesOf('GR', 'Косинец', [official])).toEqual(['el present Κωσταράζιον 1940-']);
    const near = [told('el', 'Νεοχώρι Μελίκης'), told('el', 'Νεοχώρι', 'native')];
    expect(namesOf('GR', 'Нихор', near)).toEqual(['el present Νεοχώρι']);
  });

  it('has nothing to say about a place without answers', () => {
    expect(namesOf('GR', 'Косинец', [])).toEqual([]);
    expect(namesOf('GR', 'Косинец', [told('mk', 'Косинец')])).toEqual([]);
  });

  it.each<[CountryAbroad, Told, string]>([
    ['RO', told('ro', 'Comuna Beştepe, Tulcea'), 'ro present Beștepe'],
    ['RO', told('ro', 'Beidaud (sat)'), 'ro present Beidaud'],
    ['RS', told('sr', 'Ljubljana Džep'), 'sr present Љубљана Џеп'],
    ['MK', told('mk', "С'лп"), 'mk present С’лп'],
    ['UA', told('uk', 'Кам\u0301янка'), 'uk present Камянка'],
    ['TR', told('tr', 'Karahalil köyü'), 'tr present Karahalil'],
    ['GR', told('el', 'Νέoς Σκοπός'), 'el present Νέος Σκοπός'],
  ])('writes a name in %s as its state does', (country, name, expected) => {
    expect(namesOf(country, 'Косинец', [name])).toEqual([expected]);
  });

  it.each([
    told('el', 'Kostarazi'),
    told('el', 'Κοινότητα Κωσταραζίου'),
    told('el', 'Ένα δύο τρία τέσσερα πέντε'),
  ])('does not take %j for a name', (name) => {
    expect(namesOf('GR', 'Косинец', [name])).toEqual([]);
  });

  it('leaves out what we know to be a mistake', () => {
    const answers = [told('bg', 'Битолско', 'alias'), told('bg', 'Монастир', 'alias')];
    expect(namesOf('MK', 'Битоля', answers)).toContain('bg former Битолско');
    expect(namesOf('MK', 'Битоля', answers, { mistakes: { Q100: ['Битолско'] } })).toEqual([
      'bg former Монастир',
    ]);
  });

  it('adds the names that Wikidata does not know', () => {
    const more = { moreNames: { Q100: ['Манастир'] } };
    expect(namesOf('MK', 'Битоля', [told('mk', 'Битола')], more)).toEqual([
      'bg former Манастир (geonames)',
      'mk present Битола',
    ]);
  });

  it('knows a Turkish name of its own, but not the Romanian one that Turkish articles repeat', () => {
    const present = told('ro', 'Medgidia');
    const turkish = [present, told('tr', 'Mecidiye'), told('tr', 'Karasu', 'alias')];
    expect(namesOf('RO', 'Меджидия', turkish)).toContain('tr foreign Karasu');
    const same = [told('ro', 'Horia'), told('tr', 'Horia')];
    expect(namesOf('RO', 'Мусулбей', same)).toEqual(['ro present Horia']);
  });

  it('believes the title of a Turkish article about a town, but not of one about a village', () => {
    const answers = [told('mk', 'Охрид'), told('tr', 'Ohri'), told('tr', 'Ohrid', 'alias')];
    expect(namesOf('MK', 'Охрид', answers)).toEqual(['mk present Охрид']);
    expect(namesOf('MK', 'Охрид', answers, { kind: 'town' })).toEqual([
      'mk present Охрид',
      'tr foreign Ohri',
    ]);
  });

  it('knows the words that say what a place is', () => {
    expect(namesOf('TR', 'Бунархисар', [told('tr', 'Pınarhisar ilçesi')])).toEqual([
      'tr present Pınarhisar',
    ]);
    expect(namesOf('RS', 'Панчево', [told('sr', 'Град Панчево')])).toEqual(['sr present Панчево']);
  });

  it('does not ask for a foreign name in Turkey, where Turkish is the language of the state', () => {
    const answers = [
      told('tr', 'Kırklareli'),
      told('tr', 'Kırkkilise', 'official', { until: 1924 }),
    ];
    expect(namesOf('TR', 'Лозенград', answers)).toEqual([
      'tr former Kırkkilise -1924',
      'tr present Kırklareli',
    ]);
  });

  it('keeps the names of namesakes apart', () => {
    const answers = [told('mk', 'Крушево'), told('tr', 'Alaca')];
    expect(namesOf('MK', 'Крушево', answers, { others: ['Крушево'] })).toEqual([
      'mk present Крушево',
    ]);
  });
});
