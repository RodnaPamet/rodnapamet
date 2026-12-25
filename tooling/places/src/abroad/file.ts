import type { CatalogueAbroad, PlaceName, SettlementAbroad } from '@rodnapamet/domain';
import { compare, countBy, inWords } from '../difference.ts';
import { inLines } from '../lists.ts';
import { SOURCES } from '../names/file.ts';

/** GeoNames gave what Wikidata had wrong or did not know: see ours.ts. */
const GEONAMES = 'GeoNames, www.geonames.org, CC BY 4.0';
const OURS = [SOURCES.wikidata, `${GEONAMES}; for eight points`];

/** The sources of the names abroad. */
export const SOURCES_OF_NAMES = [SOURCES.wikidata, `${GEONAMES}; for one name`];

/** The text of the file with the places beyond the borders. */
export function textOfAbroad(catalogue: CatalogueAbroad): string {
  return `{\n${[
    inLines('sources', OURS),
    `  "validOn": ${JSON.stringify(catalogue.validOn)}`,
    inLines('lands', catalogue.lands),
    inLines('areas', catalogue.areas),
    inLines('settlements', catalogue.settlements),
  ].join(',\n')}\n}\n`;
}

/** What a person reads before the new list is written. */
export function changesAbroad(
  before: CatalogueAbroad | undefined,
  { catalogue, kept }: { catalogue: CatalogueAbroad; kept: readonly SettlementAbroad[] },
  names: readonly PlaceName[],
): string {
  const { validOn, lands, areas, settlements } = catalogue;
  const landOf = new Map(areas.map(({ id, land }) => [id, land]));
  const named = new Set(
    names.filter(({ kind }) => kind === 'present').map(({ settlement }) => settlement),
  );
  const listed = (places: readonly SettlementAbroad[]) =>
    [places.length, ...places.map(({ id, name }) => `${id} ${name}`)].join(', ');
  return [
    `Asked on ${validOn}${before ? ` (before: ${before.validOn})` : ''}.`,
    compare('Lands', before?.lands ?? [], lands, ({ id }) => id),
    compare('Areas', before?.areas ?? [], areas, ({ id }) => id),
    compare('Settlements', before?.settlements ?? [], settlements, ({ id }) => String(id)),
    `By land: ${inWords(countBy(settlements, ({ area }) => landOf.get(area) ?? ''))}`,
    `By kind: ${inWords(countBy(settlements, ({ kind, status }) => `${status} ${kind}`))}`,
    `Kept, although the source no longer has them: ${listed(kept)}`,
    `Without the name that their state uses: ${listed(settlements.filter(({ id }) => !named.has(id)))}`,
  ].join('\n');
}
