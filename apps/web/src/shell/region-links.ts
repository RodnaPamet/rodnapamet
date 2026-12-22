import { useLocale, useTranslations } from 'next-intl';
import { REGION_SLUGS } from '../regions.ts';
import { addressOf } from './places.ts';
import { regionPage } from './site-map.ts';

/** All regions for the map, in the order of the alphabet. */
export function useRegionLinks() {
  const regions = useTranslations('regions');
  const locale = useLocale();
  return REGION_SLUGS.map((slug) => ({
    slug,
    name: regions(slug),
    href: addressOf(regionPage(slug), locale),
  })).toSorted((a, b) => a.name.localeCompare(b.name, 'bg'));
}
