import type { PublicItem } from '@rodnapamet/core/archive';
import { mayBeOldStyle, MENTION_ROLES, paragraphsOf, WRITTEN } from '@rodnapamet/domain';
import { Facts, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { Fragment } from 'react';
import { sayDate } from '../contribute/say-date.ts';
import { MESSAGES } from '../i18n/messages.ts';
import type { Locale } from '../i18n/routing.ts';
import { nameIn, type Texts } from '../places/names.ts';
import { whereIs, withSmallStart, type Settled } from '../places/whereabouts.ts';
import { addressesFor, addressOf } from '../shell/places.ts';
import { Shell } from '../shell/Shell.tsx';
import { itemPage, settlementPage } from '../shell/site-map.ts';
import { FindWords } from './FindWords.tsx';
import { Pictures } from './Pictures.tsx';
import { Share } from './Share.tsx';

export interface ItemShown {
  readonly id: string;
  readonly item: PublicItem;
  /** The villages and towns that it is about, as they are today. */
  readonly places: readonly Settled[];
}

type Mention = PublicItem['mentions'][number];

export async function describeItem({ id, item, places }: ItemShown): Promise<Metadata> {
  const [t, locale] = [await getTranslations(), await getLocale()];
  const names = places.map(({ settlement }) => nameIn(locale, settlement));
  const from =
    names.length > 0
      ? t.markup(`item.from.${item.kind}`, {
          names: new Intl.ListFormat(locale).format(names),
          places: (words) => words,
        })
      : t(`item.kinds.${item.kind}`);
  return {
    title: `${item.title}, ${withSmallStart(from)}`,
    alternates: addressesFor(itemPage(id), locale),
    // Until everything in the archive can be found and looked through: see docs/adr/0047-pages-of-items.md.
    robots: { index: false },
  };
}

/** The page of something in the archive: what it shows, what is known about it, and what one may do with it. */
export function ItemPage({ id, item, places }: ItemShown) {
  const t = useTranslations();
  const locale = useLocale();
  const { kind, title, description, pictures } = item;
  const words = MESSAGES[locale].item;
  const isBook = WRITTEN.includes(kind);
  const count = pictures.reduce((sum, { pages }) => sum + pages, 0);
  const hasPages = isBook && count > 1;
  const language = item.language ?? undefined;

  return (
    <Shell here={itemPage(id)}>
      <Stripe tone="red" level={1}>
        {title}
      </Stripe>
      <Parchment>
        <Lead>
          {places.length > 0
            ? t.rich(`item.from.${kind}`, {
                names: '',
                places: () => <PlacesOf places={places} locale={locale} />,
              })
            : t(`item.kinds.${kind}`)}
        </Lead>
        <Pictures
          item={id}
          {...{ title, isBook, language, pictures }}
          toCorrect={addressOf('/popravka/tekst', locale)}
          words={words.reader}
          share={words.share}
        />
        <p>
          {t(`item.hint.${kind}`)}
          {hasPages && ` ${t('item.pages', { count })}`}
        </p>
        {hasPages && (
          <FindWords
            address={`/api/v1/archive/items/${id}`}
            language={language}
            words={words.find}
            again={words.reader.again}
          />
        )}
        {description !== null &&
          paragraphsOf(description).map((part, place) => <Lead key={place}>{part}</Lead>)}
        <Facts
          facts={[
            ...factsOf({ item, places }, t, locale),
            { name: t('item.facts.rights'), value: t(`item.rights.${item.rights}`) },
          ]}
        />
        <Share title={title} words={words.share} />
        <p>
          <a href={addressOf('/pishi-ni', locale)}>{t('item.report')}</a>
        </p>
      </Parchment>
    </Shell>
  );
}

/** "Белица, Трявна и Габрово", each with a link to its archive. */
function PlacesOf({
  places,
  locale,
}: {
  readonly places: readonly Settled[];
  readonly locale: Locale;
}) {
  const numbers = places.map((_, place) => String(place));
  return new Intl.ListFormat(locale).formatToParts(numbers).map(({ type, value }, part) => {
    const settlement = type === 'element' ? places[Number(value)]?.settlement : undefined;
    return (
      <Fragment key={part}>
        {settlement ? (
          <a href={`${addressOf(settlementPage(settlement), locale)}#archive`}>
            {nameIn(locale, settlement)}
          </a>
        ) : (
          value
        )}
      </Fragment>
    );
  });
}

/** What is not known is not mentioned either. */
function factsOf({ item, places }: Omit<ItemShown, 'id'>, t: Texts, locale: Locale) {
  const { mentions, institution, source, language } = item;
  const people = MENTION_ROLES.map((role) => {
    const those = mentions.filter((mention) => mention.role === role);
    const inOrder = role === 'shown' && item.kind === 'photo' && fromLeftToRight(those);
    return {
      name: t(`item.facts.${inOrder ? 'leftToRight' : role}`),
      value: (inOrder || those).map((mention) => fullName(mention, t)).join(', '),
    };
  });
  return [
    { name: t('item.facts.when'), value: whenIs(item, t, locale) },
    {
      name: t('item.facts.where'),
      value: places
        .map((settled) => {
          const where = withSmallStart(whereIs(t, locale, settled));
          return `${nameIn(locale, settled.settlement)}, ${where}`;
        })
        .join('; '),
    },
    ...people,
    { name: t('item.facts.original'), value: institution },
    { name: t('item.facts.source'), value: source },
    {
      name: t('item.facts.language'),
      value: language !== null && new Intl.DisplayNames(locale, { type: 'language' }).of(language),
    },
  ].filter(({ value }) => Boolean(value));
}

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
