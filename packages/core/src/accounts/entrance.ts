import { Refusal } from '@rodnapamet/contracts';
import type { SystemTransaction } from '@rodnapamet/db';
import { randomUUID } from 'node:crypto';
import { beginSession, type Device, type NewSession } from './session.ts';

/** Where a way in leads: to a session, or to the question for a code from an app. */
export type Entrance = { readonly session: NewSession } | { readonly half: string };

/**
 * Lets a member in who has shown a password, a code or a profile elsewhere. Members with an app have
 * shown only the first of two things then. Whoever calls it holds the member, so nobody gets in with
 * one thing alone at the moment when the second is turned on.
 */
export async function enter(
  tx: SystemTransaction,
  memberId: string,
  device: Device,
  now: Date,
): Promise<Entrance> {
  const apps = await tx.authenticator.count({ where: { memberId, confirmedAt: { not: null } } });
  if (apps === 0) return { session: await beginSession(tx, memberId, device, now) };
  const half = randomUUID();
  await tx.halfSession.create({ data: { id: half, memberId, createdAt: now } });
  return { half };
}

/** Asks for the second step if there is one. Call it when what `enter` has written is safely kept. */
export function entered(entrance: Entrance): NewSession {
  if ('session' in entrance) return entrance.session;
  throw new Refusal('second_step', { secondStep: { id: entrance.half } });
}
