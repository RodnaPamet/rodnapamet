import { randomBytes, randomUUID } from 'node:crypto';
import type { DataRequest } from '@rodnapamet/contracts';
import { VISITOR } from '@rodnapamet/domain';
import { confirmRequest, receiveRequest } from '../../src/data-requests/index.ts';
import { askToConfirm, type RequestDesk } from '../../src/data-requests/letters.ts';
import { makeAdmin } from '../../src/staff.ts';
import { memoryPost } from '../../src/testing/index.ts';
import { accounts, EMAIL, SITE } from '../accounts/tools.ts';

export const TEAM = 'team@example.org';
export const VERA = 'vera@example.org';
export const request = (changes: Partial<DataRequest> = {}): DataRequest => ({
  id: randomUUID(),
  name: 'Вера Примерова',
  email: VERA,
  language: 'bg',
  subject: 'deceased',
  personName: 'Стоян Примеров',
  wish: 'copy',
  details: 'Той ми беше дядо.\n\nРоден е в {number}.',
  ...changes,
});

/** The team with its mailbox, and Vera, who has no account and asks about her grandfather. */
export async function office(asked = request(), unknownAddresses: readonly string[] = []) {
  const all = await accounts();
  const { database, clock } = all;
  const linkSecret = randomBytes(16).toString('hex');
  const post = memoryPost(unknownAddresses);
  const desk: RequestDesk = {
    database,
    post,
    clock,
    linkSecret,
    teamMailbox: TEAM,
    siteUrl: SITE,
  };
  const tools = { ...all.tools, linkSecret };
  const { id } = asked;
  await receiveRequest(VISITOR, asked, tools);

  const token = async () => {
    await askToConfirm(id, desk);
    return (
      post.letters
        .at(-1)
        ?.text.split(/[#\n]/u)
        .find((part) => part.length === 64) ?? ''
    );
  };
  const confirm = async () => confirmRequest(await token(), tools);
  /** The letters since the last look. */
  let seen = 0;
  const news = () => {
    const letters = post.letters.slice(seen);
    seen = post.letters.length;
    return letters;
  };
  const events = async () => {
    const { rows } = await database.admin.query<{ name: string }>(
      "SELECT name FROM outbox WHERE name LIKE 'data_request.%' ORDER BY position",
    );
    return rows.map(({ name }) => name.replace('data_request.', ''));
  };
  const admin = async () => {
    const session = await all.join(EMAIL);
    const { member } = await all.signedIn(session);
    await database.admin.query("INSERT INTO profile (member_id, name) VALUES ($1, 'Име')", [
      member.id,
    ]);
    await all.addApp(session);
    await makeAdmin(EMAIL, all.tools);
    return () => all.signedIn(session);
  };
  return { ...all, tools, desk, post, asked, id, token, confirm, news, events, admin };
}
