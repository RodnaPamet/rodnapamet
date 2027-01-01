import { paragraphsOf, TYPE_OF_MANIFEST, WRITTEN } from '@rodnapamet/domain';
import { Facts, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { Fragment } from 'react';
import { MESSAGES } from '../i18n/messages.ts';
import type { Locale } from '../i18n/routing.ts';
import { nameIn } from '../places/names.ts';
import { withSmallStart, type Settled } from '../places/whereabouts.ts';
import { addressesFor, addressOf } from '../shell/places.ts';
import { Shell } from '../shell/Shell.tsx';
import { itemPage, settlementPage } from '../shell/site-map.ts';
import { factsOf, termsOf, type ItemShown } from './facts.ts';
import { FindWords } from './FindWords.tsx';
import { manifestAddress } from './manifest.ts';
import { Pictures } from './Pictures.tsx';
import { Share } from './Share.tsx';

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
    alternates: {
      ...addressesFor(itemPage(id), locale),
      ...(item.isForLibraries && { types: { [TYPE_OF_MANIFEST]: manifestAddress(id) } }),
    },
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
        <Facts facts={[...factsOf({ item, places }, t, locale), termsOf(item, t)]} />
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
