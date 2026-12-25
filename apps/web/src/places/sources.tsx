import type { ReactNode } from 'react';

const linkTo = (address: string) => (words: ReactNode) => <a href={address}>{words}</a>;

/** The licences ask for these names wherever the places are shown; docs/places.md. */
export const SOURCES = {
  nsi: linkTo('https://www.nsi.bg'),
  geonames: linkTo('https://www.geonames.org'),
  licence: linkTo('https://creativecommons.org/licenses/by/4.0/'),
  wikidata: linkTo('https://www.wikidata.org'),
  earth: linkTo('https://www.naturalearthdata.com'),
};
