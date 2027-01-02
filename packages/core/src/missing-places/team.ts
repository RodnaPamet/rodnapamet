import {
  MISSING_AT_ONCE,
  Refusal,
  type DecidedMissingPlace,
  type MissingPlaceDecision,
  type MissingPlaces,
  type MissingPlacesWish,
} from '@rodnapamet/contracts';
import { addPlace, findPlaces, type SignedIn, type ViewerTransaction } from '@rodnapamet/db';
import { may, type Point, type Standing } from '@rodnapamet/domain';
import { writeDown } from '../audit.ts';
import { firstOf, PLACE, placeOf } from '../corrections/page.ts';
import { tell } from '../notifications/tell.ts';
import { mustBeAllowed } from '../policies/allowed.ts';
import type { StaffTools } from '../staff.ts';
import { statusOf, TOLD } from './told.ts';

const mayAdd = (who: Standing | undefined) => may(who, 'add_place');

/** So many places with a similar name stand beside one that somebody misses. */
const MOST_ALIKE = 3;

/** The database says that they are either both there or both not. */
const pointOf = (latitude: number | null, longitude: number | null): Point | null =>
  latitude === null || longitude === null ? null : { latitude, longitude };

/** Which places members miss, those that wait the longest first. */
export async function listMissingPlaces(
  staff: SignedIn,
  { after }: MissingPlacesWish,
  { database, clock }: StaffTools,
): Promise<MissingPlaces> {
  const found = await database.withSystem('List the places that members miss', async (tx) => {
    await mustBeAllowed(tx, staff, clock.now(), mayAdd);
    return tx.missingPlace.findMany({
      where: { state: 'waiting' },
      select: {
        ...{ ...TOLD, memberId: true, latitude: true, longitude: true, history: true },
        ...{ source: true, neighbour: { select: PLACE } },
      },
      orderBy: [{ sentAt: 'asc' }, { id: 'asc' }],
      ...(after !== undefined && { cursor: { id: after }, skip: 1 }),
      take: MISSING_AT_ONCE + 1,
    });
  });
  const { shown, next } = firstOf(found, MISSING_AT_ONCE);
  return database.withViewer(staff.member, async (tx) => {
    const places: MissingPlaces['places'] = [];
    for (const place of shown) {
      const { memberId, neighbour, status, latitude, longitude, sentAt, ...told } = place;
      places.push({
        ...{ ...told, status: statusOf(status), near: placeOf(neighbour), member: memberId },
        ...{ point: pointOf(latitude, longitude), sentAt: sentAt.toISOString() },
        alike: await alikeTo(tx, told.name),
      });
    }
    return { places, next };
  });
}

async function alikeTo(
  tx: ViewerTransaction,
  name: string,
): Promise<MissingPlaces['places'][number]['alike']> {
  const { places } = await findPlaces(tx, name, MOST_ALIKE);
  return places.map(({ id, name, kind, status, municipality }) => ({
    ...{ id, name, kind, status, municipality: municipality?.name ?? null },
  }));
}

/** Gives a place that a member misses its own page, or says why not. */
export const decideMissingPlace = (
  staff: SignedIn,
  id: string,
  decision: MissingPlaceDecision,
  { database, clock }: StaffTools,
): Promise<DecidedMissingPlace> =>
  database.withSystem('Decide about a place that a member misses', async (tx) => {
    const now = clock.now();
    // First, so that nobody else learns whether there is such a place.
    await mustBeAllowed(tx, staff, now, mayAdd);
    const told = await tx.missingPlace.findUnique({ where: { id } });
    if (told === null) throw new Refusal('not_found');
    if (told.state !== 'waiting') throw new Refusal('conflict');
    const { near, name, kind, history, source } = told;
    const point = pointOf(told.latitude, told.longitude);
    const place = { ...{ name, kind, history, source }, status: statusOf(told.status), point };
    const became = decision.decision === 'accept' ? await addPlace(tx, place, { near, now }) : null;
    const { count } = await tx.missingPlace.updateMany({
      where: { id, state: 'waiting' },
      data: {
        ...{ became, decidedAt: now, decidedBy: staff.member.id },
        ...(decision.decision === 'accept'
          ? { state: 'accepted' }
          : { state: 'declined', reason: decision.reason }),
      },
    });
    // Somebody else decided while we were at it. Then the place that we made just now goes away again.
    if (count === 0) throw new Refusal('conflict');
    const action = became === null ? 'place_declined' : 'place_added';
    const settlement = became ?? near;
    if (told.memberId !== staff.member.id) {
      await tell(tx, { memberId: told.memberId, kind: action, about: { settlement } }, now);
    }
    await writeDown(database, staff.member, { action, settlement });
    if (became === null) return { became };
    const page = await tx.settlement.findUniqueOrThrow({ where: { id: became }, select: PLACE });
    return { became: placeOf(page) };
  });
