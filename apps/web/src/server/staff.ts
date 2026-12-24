import type { ActsWish, MemberWish, Opening } from '@rodnapamet/contracts';
import { systemClock } from '@rodnapamet/core/clock';
import * as team from '@rodnapamet/core/console';
import type { SignedIn } from '@rodnapamet/db';
import { openedDatabase } from './database.ts';

const tools = () => ({ database: openedDatabase(), clock: systemClock });

export const findMember = async (staff: SignedIn, wish: MemberWish) => ({
  member: await team.findMember(staff, wish, tools()),
});

export const openMember = (staff: SignedIn, id: string, opening: Opening) =>
  team.openMember(staff, id, opening, tools());

export const listActs = (staff: SignedIn, wish: ActsWish) => team.listActs(staff, wish, tools());
