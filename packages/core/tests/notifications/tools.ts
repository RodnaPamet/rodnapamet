import { expect } from 'vitest';
import { gatherNotifications, tellOfNotifications } from '../../src/notifications/index.ts';
import { tell, type News } from '../../src/notifications/tell.ts';
import { accounts } from '../accounts/tools.ts';
import { archive } from '../archive/tools.ts';

/** Ana, who has an e-mail address and brings things to the archive, and everything that she is told. */
export async function newsroom() {
  const house = await accounts();
  const { tools, database, clock, post } = house;
  const session = await house.join();
  const signedIn = await house.whoHas(session);
  if (!signedIn) throw new Error('Nobody has signed in.');
  const ana = signedIn.member;
  const shelf = await archive({ ana, database, clock });
  const item = await shelf.published({ title: 'Сватбата на Донка' });

  /** What a use case does when something has happened. */
  const happen = (kind: News['kind'], changes: Partial<News> = {}) =>
    database.withSystem('Something happens in a test', (tx) =>
      tell(tx, { memberId: ana.id, kind, about: { itemId: item }, ...changes }, clock.now()),
    );
  const rounds = async () =>
    (await database.admin.query<{ id: string }>('SELECT id FROM notification_round ORDER BY id'))
      .rows;
  /** What the worker does every minute. Answers the letters that have gone. */
  const deliver = async () => {
    const before = post.letters.length;
    await gatherNotifications(tools);
    for (const { id } of await rounds()) await tellOfNotifications(id, tools);
    return post.letters.slice(before);
  };
  return {
    ...{ house, tools, database, clock, ana, signedIn, session, shelf, item },
    ...{ happen, rounds, deliver },
  };
}

/** The token at the end of a letter with which it stops all others. */
export function stopIn(text: string): string {
  const token = /\/spri-izvestiyata#(?<token>[\w-]+)/u.exec(text)?.groups?.['token'];
  expect(token).toBeDefined();
  return token ?? '';
}
