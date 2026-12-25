import type { useTranslations } from 'next-intl';
import type { Locale } from '../i18n/routing.ts';
import type { Whole } from '../shell/site-map.ts';

export type Texts = ReturnType<typeof useTranslations<never>>;

/** "Габрово" or "Македония". */
export const nameOfWhole = (t: Texts, whole: Whole): string =>
  whole.kind === 'region' ? t(`regions.${whole.slug}`) : t(`lands.${whole.slug}`);

/** "Област Габрово" or "Македония". */
export function titleOfWhole(t: Texts, whole: Whole): string {
  const name = nameOfWhole(t, whole);
  return whole.kind === 'region' ? t('region.title', { name }) : name;
}

interface Named {
  readonly name: string;
  readonly nameLatin: string;
}

export const nameIn = (locale: Locale, { name, nameLatin }: Named) =>
  locale === 'bg' ? name : nameLatin;

/** By the alphabet of the reader. */
export function inOrder<Item extends Named>(items: Iterable<Item>, locale: Locale): Item[] {
  const { compare } = new Intl.Collator(locale);
  return [...items].sort((a, b) => compare(nameIn(locale, a), nameIn(locale, b)));
}
