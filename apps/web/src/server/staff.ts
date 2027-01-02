import type {
  ActsWish,
  AgeCorrection,
  MemberWish,
  Opening,
  SpaceGiven,
  SuspensionWish,
} from '@rodnapamet/contracts';
import { systemClock } from '@rodnapamet/core/clock';
import * as team from '@rodnapamet/core/console';
import { appoint, dismiss, type RoleOfMember } from '@rodnapamet/core/staff';
import type { SignedIn } from '@rodnapamet/db';
import { openedDatabase } from './database.ts';

const tools = () => ({ database: openedDatabase(), clock: systemClock });

export const findMember = async (staff: SignedIn, wish: MemberWish) => ({
  member: await team.findMember(staff, wish, tools()),
});

export const openMember = (staff: SignedIn, id: string, opening: Opening) =>
  team.openMember(staff, id, opening, tools());

export const listActs = (staff: SignedIn, wish: ActsWish) => team.listActs(staff, wish, tools());

export const giveSpace = (staff: SignedIn, id: string, space: SpaceGiven) =>
  team.giveSpace(staff, id, space, tools());

export const correctAge = (staff: SignedIn, id: string, correction: AgeCorrection) =>
  team.correctAge(staff, id, correction, tools());

export const suspendMember = (staff: SignedIn, id: string, wish: SuspensionWish) =>
  team.suspend(staff, id, wish, tools());

export const liftSuspension = (staff: SignedIn, id: string) =>
  team.liftSuspension(staff, id, tools());

export const giveRole = (staff: SignedIn, wanted: RoleOfMember) => appoint(staff, wanted, tools());

export const takeRole = (staff: SignedIn, wanted: RoleOfMember) => dismiss(staff, wanted, tools());
