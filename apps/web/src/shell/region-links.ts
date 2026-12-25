import { useLocale, useTranslations } from 'next-intl';
import { LAND_SLUGS, REGION_SLUGS } from '../regions.ts';
import { addressOf } from './places.ts';
import { wholePage } from './site-map.ts';

/** All regions for the map, in the order of the alphabet. */
export function useRegionLinks() {
  const regions = useTranslations('regions');
  const locale = useLocale();
  return REGION_SLUGS.map((slug) => ({
    slug,
    name: regions(slug),
    href: addressOf(wholePage({ kind: 'region', slug }), locale),
  })).toSorted((a, b) => a.name.localeCompare(b.name, 'bg'));
}

/** The lands beyond the borders, which the map does not show. */
export function useLandLinks() {
  const lands = useTranslations('lands');
  const locale = useLocale();
  return LAND_SLUGS.map((slug) => ({
    id: slug,
    name: lands(slug),
    href: addressOf(wholePage({ kind: 'land', slug }), locale),
  }));
}
