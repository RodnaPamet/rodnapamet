import type { PublicItem } from '@rodnapamet/core/archive';
import { mayBeOldStyle, MENTION_ROLES } from '@rodnapamet/domain';
import { sayDate } from '../contribute/say-date.ts';
import type { Locale } from '../i18n/locales.ts';
import { MESSAGES } from '../i18n/messages.ts';
import { nameIn, type Texts } from '../places/names.ts';
import { whereIs, withSmallStart, type Settled } from '../places/whereabouts.ts';

export interface ItemShown {
  readonly id: string;
  readonly item: PublicItem;
  /** The villages and towns that it is about, as they are today. */
  readonly places: readonly Settled[];
}

export interface Fact {
  readonly name: string;
  readonly value: string;
}

type Mention = PublicItem['mentions'][number];

/** What is not known is not mentioned either. */
export function factsOf({ item, places }: Omit<ItemShown, 'id'>, t: Texts, locale: Locale): Fact[] {
  const { mentions, institution, source, language } = item;
  const people = MENTION_ROLES.map((role) => {
    const those = mentions.filter((mention) => mention.role === role);
    const inOrder = role === 'shown' && item.kind === 'photo' && fromLeftToRight(those);
    return {
      name: t(`item.facts.${inOrder ? 'leftToRight' : role}`),
      value: (inOrder || those).map((mention) => fullName(mention, t)).join(', '),
    };
  });
  const where = places.map((settled) => {
    const around = withSmallStart(whereIs(t, locale, settled));
    return `${nameIn(locale, settled.settlement)}, ${around}`;
  });
  return [
    { name: t('item.facts.when'), value: whenIs(item, t, locale) },
    { name: t('item.facts.where'), value: where.join('; ') },
    ...people,
    { name: t('item.facts.original'), value: institution },
    { name: t('item.facts.source'), value: source },
    {
      name: t('item.facts.language'),
      value: language && new Intl.DisplayNames(locale, { type: 'language' }).of(language),
    },
  ].flatMap(({ name, value }) => (value ? [{ name, value }] : []));
}

/** What one may do with it. */
export const termsOf = ({ rights }: PublicItem, t: Texts): Fact => ({
  name: t('item.facts.rights'),
  value: t(`item.rights.${rights}`),
});

function whenIs({ date, dated }: PublicItem, t: Texts, locale: Locale): string | null {
  if (!date) return dated;
  const said = sayDate(date.edtf, MESSAGES[locale].tell.dates, locale);
  if (!mayBeOldStyle(date.edtf)) return said;
  return t(`item.calendar.${date.calendar ?? 'unknown'}`, { date: said });
}

/** Nothing if it is not known of everybody where they are, or if there is only one. */
function fromLeftToRight(people: readonly Mention[]): readonly Mention[] | false {
  const known = people.flatMap(({ position, ...mention }) =>
    position && 'x' in position ? [{ ...mention, x: position.x }] : [],
  );
  if (known.length < 2 || known.length < people.length) return false;
  return known.toSorted((one, other) => one.x - other.x);
}

function fullName({ name, bornIn, diedIn }: Mention, t: Texts): string {
  const born = bornIn === undefined ? undefined : String(bornIn);
  const died = diedIn === undefined ? undefined : String(diedIn);
  if (born !== undefined && died !== undefined) return t('item.years.both', { name, born, died });
  if (born !== undefined) return t('item.years.born', { name, born });
  return died === undefined ? name : t('item.years.died', { name, died });
}
