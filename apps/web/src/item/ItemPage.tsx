import { CONTACT_LIMITS, recogniseSomebody, sendReport, visitItem } from '@rodnapamet/contracts';
import { paragraphsOf, TYPE_OF_MANIFEST } from '@rodnapamet/domain';
import { Facts, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { Fragment } from 'react';
import { MESSAGES } from '../i18n/messages.ts';
import type { Locale } from '../i18n/routing.ts';
import { nameIn } from '../places/names.ts';
import { withSmallStart, type Settled } from '../places/whereabouts.ts';
import { FIRST_PICTURE } from '../recognised/first-picture.ts';
import { RecogniseLink } from '../recognised/RecogniseLink.tsx';
import { ReportLink } from '../reports/ReportLink.tsx';
import { addressesFor, addressOf } from '../shell/places.ts';
import { Shell } from '../shell/Shell.tsx';
import { itemPage, settlementPage } from '../shell/site-map.ts';
import { factsOf, termsOf, type ItemShown } from './facts.ts';
import { manifestAddress } from './manifest.ts';
import { Pictured } from './Pictured.tsx';
import { Recorded } from './Recorded.tsx';
import { Share } from './Share.tsx';
import { Visit } from './Visit.tsx';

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
      ...(item.kind !== 'audio' &&
        item.isForLibraries && { types: { [TYPE_OF_MANIFEST]: manifestAddress(id) } }),
    },
    // Or a search engine would be the search of the archive for everybody: docs/adr/0072-only-members-look-through-the-whole-archive.md.
    robots: { index: false },
  };
}

/** The page of something in the archive: what it shows or lets hear, what is known about it, and what one may do with it. */
export function ItemPage({ id, item, places, homes }: ItemShown) {
  const t = useTranslations();
  const locale = useLocale();
  const { kind, title, description } = item;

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
        {item.kind === 'audio' ? (
          <Recorded id={id} item={item} />
        ) : (
          <Pictured id={id} item={item} />
        )}
        {description !== null &&
          paragraphsOf(description).map((part, place) => <Lead key={place}>{part}</Lead>)}
        <Facts facts={[...factsOf({ item, places, homes }, t, locale), termsOf(item, t)]} />
        {(item.kind === 'photo' || item.kind === 'album') && (
          <RecogniseLink
            path={recogniseSomebody.path.replace('{id}', id)}
            picture={FIRST_PICTURE.replace('{id}', id)}
            title={title}
            home={addressOf('/', locale)}
            language={locale}
          >
            {t('item.recognise')}
          </RecogniseLink>
        )}
        <Share title={title} words={MESSAGES[locale].item.share} />
        <ReportLink
          item={id}
          href={addressOf('/pishi-ni', locale)}
          to={sendReport.path}
          receipts={addressOf('/signal', locale)}
          language={locale}
          limits={CONTACT_LIMITS}
        >
          {t('item.report')}
        </ReportLink>
        <Visit to={visitItem.path.replace('{id}', id)} />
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
