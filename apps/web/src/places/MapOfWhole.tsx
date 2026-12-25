import { PlaceMap } from '@rodnapamet/ui';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { MAP_FILES } from '../map-files.ts';
import type { Whole } from '../shell/site-map.ts';
import { titleOfWhole } from './names.ts';

const linkTo = (address: string) => (words: ReactNode) => <a href={address}>{words}</a>;

/** The licences ask for these names wherever the places are shown; docs/places.md. */
const SOURCES = {
  nsi: linkTo('https://www.nsi.bg'),
  geonames: linkTo('https://www.geonames.org'),
  licence: linkTo('https://creativecommons.org/licenses/by/4.0/'),
  wikidata: linkTo('https://www.wikidata.org'),
  earth: linkTo('https://www.naturalearthdata.com'),
};

/** The map of a region or a land. The page of a municipality shows the one that it belongs to. */
export function MapOfWhole({ whole }: { readonly whole: Whole }) {
  const t = useTranslations();
  return (
    <PlaceMap
      still={`${MAP_FILES}/still/${whole.kind}/${whole.slug}.svg`}
      label={t('placeMap.label', { title: titleOfWhole(t, whole) })}
      credits={t.rich('placeMap.credits', SOURCES)}
    />
  );
}
