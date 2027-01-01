import type { PartOfWhole, SettlementInCatalogue } from '@rodnapamet/core/places';
import type { Locale } from '../i18n/routing.ts';
import type { Whole } from '../shell/site-map.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };
import { nameIn, nameOfWhole, type Texts } from './names.ts';

/** A village or a town, and where it lies. */
export interface Settled {
  readonly settlement: SettlementInCatalogue;
  readonly whole: Whole;
  readonly municipality: PartOfWhole;
}

const KINDS = { bg: bg.kinds, en: en.kinds };

/** The words of "Село в община Трявна, област Габрово". */
export function whereabouts(
  t: Texts,
  locale: Locale,
  { settlement, whole, municipality }: Settled,
) {
  const { kind, status } = settlement;
  return {
    kind: KINDS[locale][status === 'existing' ? kind : 'former'],
    country: municipality.country,
    name: nameIn(locale, municipality),
    belongs: whole.kind,
    whole: nameOfWhole(t, whole),
  };
}

/** "Село в община Трявна, област Габрово", without the links to them. */
export function whereIs(t: Texts, locale: Locale, settled: Settled): string {
  const same = (words: string) => words;
  const words = { home: same, all: same };
  return t.markup('settlement.where', { ...whereabouts(t, locale, settled), ...words });
}

/** For words that begin a sentence elsewhere. */
export const withSmallStart = (words: string) => words.charAt(0).toLowerCase() + words.slice(1);
