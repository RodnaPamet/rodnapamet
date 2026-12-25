import type { PartOfWhole, SettlementInList } from '@rodnapamet/core/places';
import { SETTLEMENT_KINDS } from '@rodnapamet/domain';
import { Lead } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { addressesFor, addressOf } from '../shell/places.ts';
import { municipalityPage, settlementPage, type Whole, wholePage } from '../shell/site-map.ts';
import { Listing } from './Listing.tsx';
import { inOrder, nameIn, titleOfWhole } from './names.ts';

interface Shown {
  readonly whole: Whole;
  readonly municipality: PartOfWhole;
}

export async function describeMunicipality({ whole, municipality }: Shown): Promise<Metadata> {
  const [t, locale] = [await getTranslations(), await getLocale()];
  const { country, slug } = municipality;
  const title = t('municipality.title', { country, name: nameIn(locale, municipality) });
  return {
    // Two municipalities are called Бяла.
    title: `${title}, ${titleOfWhole(t, whole)}`,
    alternates: addressesFor(municipalityPage({ whole, slug }), locale),
  };
}

/** A municipality with its places, first the towns and last the places that are no more. */
export function MunicipalityPage({
  whole,
  municipality,
  places,
}: Shown & { readonly places: readonly SettlementInList[] }) {
  const t = useTranslations();
  const locale = useLocale();
  const { country, slug } = municipality;
  const groups = Map.groupBy(inOrder(places, locale), ({ kind, status }) =>
    status === 'existing' ? kind : 'former',
  );
  const sections = [...SETTLEMENT_KINDS, 'former' as const].flatMap((group) => {
    const members = groups.get(group);
    if (!members) return [];
    return {
      heading: t(`municipality.groups.${group}`, { count: members.length }),
      names: members.map((place) => ({
        id: place.id,
        name: nameIn(locale, place),
        href: addressOf(settlementPage(place), locale),
      })),
    };
  });
  return (
    <Listing
      here={municipalityPage({ whole, slug })}
      view={{ whole, municipality: slug }}
      title={t('municipality.title', { country, name: nameIn(locale, municipality) })}
      sections={sections}
    >
      <Lead strong>
        <a href={addressOf(wholePage(whole), locale)}>{titleOfWhole(t, whole)}</a>
      </Lead>
      <Lead>{t('municipality.all', { settlements: places.length })}</Lead>
    </Listing>
  );
}
