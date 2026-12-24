import type { Opening, RecoveryWish, SuspensionWish } from '@rodnapamet/contracts';
import {
  approveRecovery,
  dropRecovery,
  findMember,
  finishRecovery,
  liftSuspension,
  listActs,
  listRecoveries,
  openMember,
  openRecovery,
  suspend,
} from '../../src/console/index.ts';
import { appoint, makeAdmin } from '../../src/staff.ts';
import { accounts, EMAIL } from '../accounts/tools.ts';

export const IVA = 'iva@example.org';
export const BOYAN = 'boyan@example.org';
export const OPENING: Opening = {
  purpose: 'help',
  reason: 'Не може да влезе, писа ни (3F2A-91BC)',
};

/** With what Boyan wants to sign in after he has lost everything. */
export const LOST: RecoveryWish = {
  by: 'email',
  email: 'boyan.new@example.org',
  check: 'old_contact',
};

export const REASONS: SuspensionWish = {
  ground: 'law',
  cause: 'report',
  explanation: 'На 28 февруари качи чужда книга (чл. 18 от ЗАПСП), {day} без съгласие.',
  days: 30,
};

/** Ana, an admin, Iva, a moderator, and Boyan, who has an ordinary account and has written to us. */
export async function team() {
  const all = await accounts();
  const { tools, database, join, signedIn, addApp } = all;
  const newcomer = async (email: string, name: string) => {
    const session = await join(email);
    const { member } = await signedIn(session);
    await database.admin.query('INSERT INTO profile (member_id, name) VALUES ($1, $2)', [
      member.id,
      name,
    ]);
    return { session, id: member.id, now: () => signedIn(session) };
  };
  const ana = await newcomer(EMAIL, 'Ана Примерова');
  const iva = await newcomer(IVA, 'Ива Примерова');
  const boyan = await newcomer(BOYAN, 'Боян Примеров');
  await addApp(ana.session);
  await makeAdmin(EMAIL, tools);
  await addApp(iva.session);
  const moderator = { memberId: iva.id, role: 'moderator', settlement: null } as const;
  await appoint(await ana.now(), moderator, tools);

  type Somebody = typeof ana;
  return {
    ...all,
    ana,
    iva,
    boyan,
    find: async (who: Somebody, wish: Parameters<typeof findMember>[1]) =>
      findMember(await who.now(), wish, tools),
    open: async (who: Somebody, id: string, opening = OPENING) =>
      openMember(await who.now(), id, opening, tools),
    suspend: async (who: Somebody, id: string, wish: Partial<SuspensionWish> = {}) =>
      suspend(await who.now(), id, { ...REASONS, ...wish }, tools),
    lift: async (who: Somebody, id: string) => liftSuspension(await who.now(), id, tools),
    lost: async (who: Somebody, wish: Parameters<typeof listRecoveries>[1] = {}) =>
      listRecoveries(await who.now(), wish, tools),
    recovery: {
      /** Answers which one it is. The team reads that in the list. */
      open: async (who: Somebody, id: string, wish = LOST) => {
        await openRecovery(await who.now(), id, wish, tools);
        const { rows } = await database.admin.query<{ id: string }>(
          'SELECT id FROM account_recovery WHERE finished_at IS NULL AND dropped_at IS NULL',
        );
        return String(rows[0]?.id);
      },
      approve: async (who: Somebody, id: string, knowsObjection = false) => {
        const approval = { check: 'knows_account', knowsObjection } as const;
        await approveRecovery(await who.now(), id, approval, tools);
      },
      finish: async (who: Somebody, id: string) => finishRecovery(await who.now(), id, tools),
      drop: async (who: Somebody, id: string) => dropRecovery(await who.now(), id, tools),
    },
    record: async (who: Somebody, wish: Parameters<typeof listActs>[1] = {}) =>
      listActs(await who.now(), wish, tools),
  };
}
