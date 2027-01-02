import type { PartOfWhole } from '@rodnapamet/core/places';
import { Lead } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { RESULTS } from '../archive/results.ts';
import { addressesFor, addressOf } from '../shell/places.ts';
import { municipalityPage, type Whole, wholePage } from '../shell/site-map.ts';
import { Listing } from './Listing.tsx';
import { inOrder, nameIn, titleOfWhole } from './names.ts';

export async function describeWhole(whole: Whole): Promise<Metadata> {
  return {
    title: titleOfWhole(await getTranslations(), whole),
    alternates: addressesFor(wholePage(whole), await getLocale()),
  };
}

/** A region or a land with its municipalities, each with the number of its places. */
export function WholePage({
  whole,
  municipalities,
}: {
  readonly whole: Whole;
  readonly municipalities: readonly PartOfWhole[];
}) {
  const t = useTranslations();
  const locale = useLocale();
  const counts = {
    parts: municipalities.length,
    settlements: municipalities.reduce((sum, { settlements }) => sum + settlements, 0),
  };
  const headingOf = ({ country }: PartOfWhole) =>
    country === 'BG' ? t('region.municipalities', counts) : t(`land.today.${country}`);
  const sections = [...Map.groupBy(inOrder(municipalities, locale), headingOf)]
    .map(([heading, parts]) => ({
      heading,
      names: parts.map((part) => ({
        id: part.id,
        name: nameIn(locale, part),
        href: addressOf(municipalityPage({ whole, slug: part.slug }), locale),
        count: part.settlements,
      })),
    }))
    .toSorted((a, b) => b.names.length - a.names.length);
  return (
    <Listing
      here={wholePage(whole)}
      view={{ whole }}
      title={titleOfWhole(t, whole)}
      sections={sections}
    >
      <Lead>{t(`${whole.kind}.all`, counts)}</Lead>
      <Lead>
        <a href={`${addressOf('/arhiv', locale)}?area=${whole.slug}#${RESULTS}`}>
          {t('region.archive')}
        </a>
      </Lead>
      <Lead>
        <a href={`${addressOf('/', locale)}#Video`}>{t('region.back')}</a>
      </Lead>
    </Listing>
  );
}
