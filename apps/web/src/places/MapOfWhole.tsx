import { listPlacePoints } from '@rodnapamet/contracts';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { MAP_FILES } from '../map-files.ts';
import { addressOf } from '../shell/places.ts';
import { allOf } from '../shell/site-map.ts';
import type { MapView } from './MapDialog.tsx';
import { titleOfWhole } from './names.ts';
import { OpenMap } from './OpenMap.tsx';

const linkTo = (address: string) => (words: ReactNode) => <a href={address}>{words}</a>;

/** The licences ask for these names wherever the places are shown; docs/places.md. */
const SOURCES = {
  nsi: linkTo('https://www.nsi.bg'),
  geonames: linkTo('https://www.geonames.org'),
  licence: linkTo('https://creativecommons.org/licenses/by/4.0/'),
  wikidata: linkTo('https://www.wikidata.org'),
  earth: linkTo('https://www.naturalearthdata.com'),
};

/**
 * The map of a region or a land, which opens larger. The page of a municipality shows the one that
 * it belongs to, and opens it where the municipality is.
 */
export function MapOfWhole({ view, title }: { readonly view: MapView; readonly title: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const { whole } = view;
  return (
    <OpenMap
      still={`${MAP_FILES}/still/${whole.kind}/${whole.slug}.svg`}
      address={`${listPlacePoints.path}?language=${locale}`}
      folders={{
        region: addressOf(allOf('region'), locale),
        land: addressOf(allOf('land'), locale),
      }}
      locale={locale}
      view={view}
      title={title}
      label={t('placeMap.label', { title: titleOfWhole(t, whole) })}
      words={{
        open: t('placeMap.open'),
        opening: t('placeMap.opening'),
        failed: t('placeMap.failed'),
      }}
      credits={t.rich('placeMap.credits', SOURCES)}
    />
  );
}
