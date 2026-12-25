import type { ApplicationDecision, ApplicationsWish, StewardWish } from '@rodnapamet/contracts';
import { systemClock } from '@rodnapamet/core/clock';
import * as stewards from '@rodnapamet/core/stewards';
import type { SignedIn } from '@rodnapamet/db';
import type { Member, Standing } from '@rodnapamet/domain';
import { openedDatabase } from './database.ts';

const tools = () => ({ database: openedDatabase(), clock: systemClock });

export const applyForStewardship = (member: Member, settlement: string, wish: StewardWish) =>
  stewards.applyForStewardship(member, settlement, wish, tools());

export const listOwnStewardships = (member: Member, standing: Standing) =>
  stewards.listOwnStewardships(member, standing, tools());

export const hideName = (member: Member, id: string) => stewards.hideName(member, id, tools());

export const stepDown = (member: Member, id: string) => stewards.stepDown(member, id, tools());

export const listApplications = (staff: SignedIn, wish: ApplicationsWish) =>
  stewards.listApplications(staff, wish, tools());

export const decideApplication = (staff: SignedIn, id: string, decision: ApplicationDecision) =>
  stewards.decideApplication(staff, id, decision, tools());

export const dismissSteward = (
  staff: SignedIn,
  whom: { readonly memberId: string; readonly settlement: string },
) => stewards.dismissSteward(staff, whom, tools());
