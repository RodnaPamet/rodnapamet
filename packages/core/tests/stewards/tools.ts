import type { StewardWish } from '@rodnapamet/contracts';
import type { SignedIn } from '@rodnapamet/db';
import type { Member } from '@rodnapamet/domain';
import type { StaffTools } from '../../src/staff.ts';
import {
  applyForStewardship,
  decideApplication,
  listApplications,
} from '../../src/stewards/index.ts';

export const WISH: StewardWish = {
  why: 'Родена съм тук и познавам старите семейства.',
  shownAs: null,
};

/** Has a member ask for a settlement, and our team say yes. */
export async function makeSteward(
  staff: SignedIn,
  member: Member,
  settlement: string,
  tools: StaffTools,
  wish: Partial<StewardWish> = {},
): Promise<void> {
  await applyForStewardship(member, settlement, { ...WISH, ...wish }, tools);
  const { applications } = await listApplications(staff, {}, tools);
  const asked = applications.find(
    (application) => application.member === member.id && application.place.id === settlement,
  );
  await decideApplication(staff, asked?.id ?? '', { decision: 'accept' }, tools);
}
