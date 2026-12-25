import { listWholes, settlementsOf } from '@rodnapamet/core/places';
import { writeLog } from '@rodnapamet/core/log';
import { whereItBroke } from '@rodnapamet/domain';
import { isWhole, type Municipality, type Whole } from '../shell/site-map.ts';
import { openedDatabase } from './database.ts';
import { kept } from './kept.ts';

const TEN_MINUTES = 10 * 60_000;

/** Every region and land with its municipalities, at hand for each question about an address. */
export const allWholes = kept(async () => (await listWholes(openedDatabase())).filter(isWhole), {
  milliseconds: TEN_MINUTES,
  onProblem: (problem) => {
    writeLog({ task: 'places', broken: whereItBroke(problem) });
  },
});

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
