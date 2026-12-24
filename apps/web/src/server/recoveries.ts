import type { RecoveriesWish, RecoveryApproval, RecoveryWish } from '@rodnapamet/contracts';
import { systemClock } from '@rodnapamet/core/clock';
import * as team from '@rodnapamet/core/console';
import type { SignedIn } from '@rodnapamet/db';
import { openedDatabase } from './database.ts';

const tools = () => ({ database: openedDatabase(), clock: systemClock });

export const listRecoveries = (staff: SignedIn, wish: RecoveriesWish) =>
  team.listRecoveries(staff, wish, tools());

export const openRecovery = (staff: SignedIn, memberId: string, wish: RecoveryWish) =>
  team.openRecovery(staff, memberId, wish, tools());

export const approveRecovery = (staff: SignedIn, id: string, approval: RecoveryApproval) =>
  team.approveRecovery(staff, id, approval, tools());

export const finishRecovery = (staff: SignedIn, id: string) =>
  team.finishRecovery(staff, id, tools());

export const dropRecovery = (staff: SignedIn, id: string) => team.dropRecovery(staff, id, tools());
