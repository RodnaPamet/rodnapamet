import type { ItemWithPages } from '@rodnapamet/core/archive';
import { manifestOf, WRITTEN, type Labelled, type Words } from '@rodnapamet/domain';
import { createTranslator } from 'next-intl';
import { filled } from '../forms/filled.ts';
import { LOCALES, type Locale } from '../i18n/locales.ts';
import { MESSAGES } from '../i18n/messages.ts';
import type { Texts } from '../places/names.ts';
import { addressOf, SITE_URL } from '../shell/places.ts';
import { itemPage } from '../shell/site-map.ts';
import { factsOf, termsOf, type ItemShown } from './facts.ts';
import type { Fact } from './known.ts';

const inFull = (address: string) => new URL(address, SITE_URL).href;

/** Where a program finds the manifest of an item, which is also the name of it. */
export const manifestAddress = (id: string) => `/api/v1/archive/items/${id}/manifest`;

/** The translator of a page knows its language from the address. A manifest has all languages in one. */
const TEXTS: Readonly<Record<Locale, Texts>> = {
  bg: createTranslator({ locale: 'bg', messages: MESSAGES.bg }),
  en: createTranslator({ locale: 'en', messages: MESSAGES.en }),
};

/** What the page of an item says, for the programs of libraries: see docs/adr/0050-items-for-other-libraries.md. */
export function manifestFor({
  id,
  item,
  places,
  pages,
}: Pick<ItemShown, 'id' | 'places'> & ItemWithPages) {
  const { kind, title, description, rights } = item;
  const { bg, en } = TEXTS;
  const english = factsOf({ item, places }, en, 'en');
  const wordFor = WRITTEN.includes(kind) ? 'page' : 'picture';
  const nameOfPage = (at: number, locale: Locale) =>
    filled(MESSAGES[locale].item.reader[wordFor], { at, count: pages.length });
  return manifestOf({
    ...{ address: inFull(`/api/v1/archive/items/${id}`), kind, title, description, rights },
    // What is not known is missing in both languages, so the same facts stand at the same places.
    facts: factsOf({ item, places }, bg, 'bg').map((fact, place) => both(fact, english[place])),
    terms: both(termsOf(item, bg), termsOf(item, en)),
    homes: LOCALES.map((language) => ({
      ...{ language, address: inFull(addressOf(itemPage(id), language)) },
    })),
    site: { address: SITE_URL.href, name: said(bg('site.name'), en('site.name')) },
    pages,
    nameOfPage: (number) => said(nameOfPage(number, 'bg'), nameOfPage(number, 'en')),
  });
}

const both = (bulgarian: Fact, english: Fact = bulgarian): Labelled => ({
  label: said(bulgarian.name, english.name),
  value: said(bulgarian.value, english.value),
});

/** What reads the same in both languages is a name, or the words of whoever sent the item. */
const said = (bulgarian: string, english: string): Words =>
  bulgarian === english ? { none: [bulgarian] } : { bg: [bulgarian], en: [english] };
