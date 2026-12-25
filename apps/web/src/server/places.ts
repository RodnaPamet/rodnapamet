import { listWholes, placesOnMap, settlementsOf } from '@rodnapamet/core/places';
import { writeLog } from '@rodnapamet/core/log';
import { whereItBroke } from '@rodnapamet/domain';
import { isWhole, type Municipality, type Whole } from '../shell/site-map.ts';
import { openedDatabase } from './database.ts';
import { kept } from './kept.ts';

const KEEPING = {
  milliseconds: 10 * 60_000,
  onProblem: (problem: unknown) => {
    writeLog({ task: 'places', broken: whereItBroke(problem) });
  },
};

/** Every region and land with its municipalities, at hand for each question about an address. */
export const allWholes = kept(
  async () => (await listWholes(openedDatabase())).filter(isWhole),
  KEEPING,
);

/** What the map shows, once for each language, because it is the largest answer that we have. */
export const pointsIn = {
  bg: kept(() => placesOnMap(openedDatabase(), 'bg'), KEEPING),
  en: kept(() => placesOnMap(openedDatabase(), 'en'), KEEPING),
};

/** The municipalities of a region or a land. */
export async function municipalitiesOf({ kind, slug }: Whole) {
  const wholes = await allWholes();
  return wholes.find((each) => each.kind === kind && each.slug === slug)?.parts ?? [];
}

export async function findMunicipality({ whole, slug }: Municipality) {
  const municipalities = await municipalitiesOf(whole);
  return municipalities.find((each) => each.slug === slug);
}

/** The places of a municipality, by its id. */
export const placesOf = (id: string) => settlementsOf(openedDatabase(), id);
