import type {
  MissingPlaceDecision,
  MissingPlacesWish,
  MissingPlaceWish,
} from '@rodnapamet/contracts';
import { systemClock } from '@rodnapamet/core/clock';
import * as missing from '@rodnapamet/core/missing-places';
import type { SignedIn } from '@rodnapamet/db';
import type { Member } from '@rodnapamet/domain';
import { openedDatabase } from './database.ts';

const tools = () => ({ database: openedDatabase(), clock: systemClock });

export const tellOfMissingPlace = (member: Member, wish: MissingPlaceWish) =>
  missing.tellOfMissingPlace(member, wish, tools());

export const listOwnMissingPlaces = (member: Member) =>
  missing.listOwnMissingPlaces(member, tools());

export const listMissingPlaces = (staff: SignedIn, wish: MissingPlacesWish) =>
  missing.listMissingPlaces(staff, wish, tools());

export const decideMissingPlace = (staff: SignedIn, id: string, decision: MissingPlaceDecision) =>
  missing.decideMissingPlace(staff, id, decision, tools());
