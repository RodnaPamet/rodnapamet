import type { FoundMember } from '@rodnapamet/contracts';
import type { Role } from '@rodnapamet/domain';

/** The roles that a member has now, the newest first. */
export const PRESENT_ROLES = {
  where: { endedAt: null },
  orderBy: { grantedAt: 'desc' },
  select: {
    role: true,
    settlement: true,
    lookedAfter: { select: { name: true } },
    grantedAt: true,
  },
} as const;

/** Nobody has more than a few, but a steward may have many places. */
export const MOST_ROLES = 100;

interface PresentRole {
  readonly role: Role;
  readonly settlement: string | null;
  readonly lookedAfter: { readonly name: string } | null;
  readonly grantedAt: Date;
}

export const shownRoles = (roles: readonly PresentRole[]): FoundMember['roles'] =>
  roles.map(({ role, settlement, lookedAfter, grantedAt }) => ({
    role,
    settlement,
    settlementName: lookedAfter?.name ?? null,
    since: grantedAt.toISOString(),
  }));
