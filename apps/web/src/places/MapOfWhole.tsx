import { listPlacePoints } from '@rodnapamet/contracts';
import { onFlatMap, type Point } from '@rodnapamet/domain';
import { useLocale, useTranslations } from 'next-intl';
import parts from '../../public/map/still/parts.json' with { type: 'json' };
import { MAP_FILES } from '../map-files.ts';
import { addressOf } from '../shell/places.ts';
import { allOf, allSettled, type Whole } from '../shell/site-map.ts';
import type { MapView } from './MapDialog.tsx';
import { titleOfWhole } from './names.ts';
import { OpenMap } from './OpenMap.tsx';
import { SOURCES } from './sources.tsx';

/**
 * The map of a region or a land, which opens larger. The page of a municipality or a settlement
 * shows the one that it belongs to, and opens it there.
 */
export function MapOfWhole({
  view,
  title,
  at,
}: {
  readonly view: MapView;
  readonly title: string;
  /** Where the settlement lies whose page it is. */
  readonly at?: Point | undefined;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { whole } = view;
  const label = { title: titleOfWhole(t, whole), name: title };
  return (
    <OpenMap
      still={`${MAP_FILES}/still/${whole.kind}/${whole.slug}.svg`}
      {...(at && { mark: markOn(whole, at) })}
      address={`${listPlacePoints.path}?language=${locale}`}
      folders={{
        region: addressOf(allOf('region'), locale),
        land: addressOf(allOf('land'), locale),
        town: addressOf(allSettled('town'), locale),
        village: addressOf(allSettled('village'), locale),
      }}
      locale={locale}
      view={view}
      title={title}
      label={at ? t('placeMap.marked', label) : t('placeMap.label', label)}
      words={{
        open: t('placeMap.open'),
        opening: t('placeMap.opening'),
        failed: t('placeMap.failed'),
      }}
      credits={t.rich('placeMap.credits', SOURCES)}
    />
  );
}

/** Where a point lies on the still picture, to a tenth of a line on it. */
function markOn({ kind, slug }: Whole, at: Point) {
  const part = parts[`${kind}/${slug}` as keyof typeof parts];
  const [x, y] = onFlatMap(at);
  const near = (value: number) => Number(value.toFixed(4));
  return { x: near((x - part.left) / part.width), y: near((y - part.top) / part.height) };
}
