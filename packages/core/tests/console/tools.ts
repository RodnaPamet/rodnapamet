import type { Opening } from '@rodnapamet/contracts';
import { findMember, listActs, openMember } from '../../src/console/index.ts';
import { appoint, makeAdmin } from '../../src/staff.ts';
import { accounts, EMAIL } from '../accounts/tools.ts';

export const IVA = 'iva@example.org';
export const BOYAN = 'boyan@example.org';
export const OPENING: Opening = {
  purpose: 'help',
  reason: 'Не може да влезе, писа ни (3F2A-91BC)',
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
    record: async (who: Somebody, wish: Parameters<typeof listActs>[1] = {}) =>
      listActs(await who.now(), wish, tools),
  };
}
