import type { PublicItem, PublicRecording } from '@rodnapamet/core/archive';
import type { Locale } from '../i18n/locales.ts';
import { MESSAGES } from '../i18n/messages.ts';
import { nameIn, titleOfWhole, type Texts } from '../places/names.ts';
import { whereIs, withSmallStart, type Settled } from '../places/whereabouts.ts';
import { isWhole } from '../shell/site-map.ts';
import { knownOf, knownTexts, type Fact, type Speaker } from './known.ts';

/** Villages and towns by the number under which somebody who speaks has told of theirs. */
export type Homes = ReadonlyMap<string, Settled>;

export interface ItemShown {
  readonly id: string;
  readonly item: PublicItem | PublicRecording;
  /** The villages and towns that it is about, as they are today. */
  readonly places: readonly Settled[];
  /** Where those come from who speak in it. */
  readonly homes?: Homes | undefined;
}

export function factsOf(
  { item, places, homes }: Omit<ItemShown, 'id'>,
  t: Texts,
  locale: Locale,
): readonly Fact[] {
  const where = places.map((settled) => {
    const around = withSmallStart(whereIs(t, locale, settled));
    return `${nameIn(locale, settled.settlement)}, ${around}`;
  });
  const homeOf = ({ settlement, region }: Speaker) => {
    const home = settlement === undefined ? undefined : homes?.get(settlement)?.settlement;
    if (home) return nameIn(locale, home);
    const whole = region !== undefined && { kind: 'region' as const, slug: region };
    return whole && isWhole(whole) ? withSmallStart(titleOfWhole(t, whole)) : undefined;
  };
  return knownOf({ item, where, homeOf }, knownTexts(MESSAGES[locale]), locale);
}

/** What one may do with it. */
export const termsOf = ({ rights }: ItemShown['item'], t: Texts): Fact => ({
  name: t('item.facts.rights'),
  value: t(`item.rights.${rights}`),
});
