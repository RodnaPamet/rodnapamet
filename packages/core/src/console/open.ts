import { Refusal, type OpenedMember, type Opening } from '@rodnapamet/contracts';
import type { Database, SignedIn } from '@rodnapamet/db';
import { ageOf, dayInBulgaria, may } from '@rodnapamet/domain';
import { GOES_ON } from '../accounts/recovery.ts';
import { writeDown } from '../audit.ts';
import type { Clock } from '../clock.ts';
import { mustBeAllowed } from '../policies/allowed.ts';
import { suspensionOf } from '../suspension.ts';
import { MOST_ROLES, PRESENT_ROLES, shownRoles } from './roles.ts';

export interface ConsoleTools {
  readonly database: Pick<Database, 'withSystem' | 'withViewer'>;
  readonly clock: Clock;
}

/**
 * Shows somebody of our team who has an account and how they sign in. Each time it needs a reason, and
 * nothing is shown before the reason is in the record, where the rest of the team and the member can
 * find it. It gives no way to act as the member: nothing here can sign in.
 */
export async function openMember(
  staff: SignedIn,
  id: string,
  { purpose, reason }: Opening,
  { database, clock }: ConsoleTools,
): Promise<OpenedMember> {
  const now = clock.now();
  const member = await database.withSystem('Open an account for our team', async (tx) => {
    await mustBeAllowed(tx, staff, now, (who) => may(who, 'see_member'));
    const found = await tx.member.findUnique({
      where: { id },
      select: {
        id: true,
        createdAt: true,
        language: true,
        email: true,
        phone: true,
        profile: { select: { name: true, grownUpOn: true } },
        authenticator: { select: { confirmedAt: true } },
        departure: { select: { dueAt: true, requestId: true } },
        roles: { ...PRESENT_ROLES, take: MOST_ROLES },
      },
    });
    if (!found) throw new Refusal('not_found');
    const own = { where: { memberId: id } };
    const used = await tx.session.aggregate({ ...own, _max: { lastUsedAt: true } });
    return {
      ...found,
      lastUsedAt: used._max.lastUsedAt,
      passwords: await tx.password.count(own),
      recoveryCodes: await tx.recoveryCode.count(own),
      passkeys: await tx.passkey.count(own),
      identities: await tx.outsideIdentity.findMany({
        ...own,
        orderBy: { provider: 'asc' },
        take: 2,
        select: { provider: true },
      }),
      suspension: await suspensionOf(tx, id, now),
      recovery: await tx.accountRecovery.findFirst({
        where: { memberId: id, ...GOES_ON },
        select: { id: true, email: true, phone: true },
      }),
    };
  });
  await writeDown(database, staff.member, { action: 'member_opened', to: id, purpose, reason });
  const { profile, departure } = member;
  const grownUpOn = profile?.grownUpOn?.toISOString().slice(0, 10) ?? null;
  return {
    id,
    since: member.createdAt.toISOString(),
    language: member.language,
    email: member.email,
    phone: member.phone,
    name: profile?.name ?? null,
    age: ageOf(profile && { grownUpOn }, dayInBulgaria(now)),
    entrance: {
      hasPassword: member.passwords > 0,
      appSince: member.authenticator?.confirmedAt?.toISOString() ?? null,
      recoveryCodesLeft: member.recoveryCodes,
      passkeys: member.passkeys,
      providers: member.identities.map(({ provider }) => provider),
    },
    lastUsedAt: member.lastUsedAt?.toISOString() ?? null,
    roles: shownRoles(member.roles),
    leavesAt: departure?.dueAt.toISOString() ?? null,
    isDeathReported: Boolean(departure?.requestId),
    suspension: member.suspension,
    recovery: member.recovery,
  };
}
