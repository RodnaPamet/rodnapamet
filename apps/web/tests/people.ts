import { randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import { answerProof } from '@rodnapamet/core/accounts/letters';
import { makeAdmin } from '@rodnapamet/core/staff';
import { memoryPost, shownByApp } from '@rodnapamet/core/testing';
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { beforeEach, vi } from 'vitest';
import { bring, connect, useDatabase } from './connect.ts';

export const [ANA, BOYAN] = ['ana@example.org', 'boyan@example.org'] as const;
const IVA = 'iva@example.org';
const PASSWORD = 'три синджира роби';
const LINK_SECRET = 'only for this test, and long enough for it';

let database: TestDatabase;

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  vi.stubEnv('RATE_LIMIT_SECRET', 'also only for this test, and long enough');
  vi.stubEnv('LINK_SECRET', LINK_SECRET);
  vi.stubEnv(
    'SECOND_STEP_KEYS',
    'for apps, and only for this test, and long enough'.replaceAll(' ', '-'),
  );
  database = await testDatabase();
  useDatabase(database);
});

/** The database that the site has in this test, to put something into it. */
export const theDatabase = () => database;

/** What the worker has: the same database, and a mailbox that keeps the letters. */
export const worker = () => {
  const post = memoryPost();
  const tools = {
    database,
    post,
    clock: { now: () => new Date() },
    linkSecret: LINK_SECRET,
    siteUrl: 'https://example.test',
    teamMailbox: 'team@example.org',
  };
  /** What the last letter has in its link. */
  const token = () =>
    /#(?<token>[\w-]{64})/u.exec(post.letters.at(-1)?.text ?? '')?.groups?.['token'] ?? '';
  return { tools, post, token };
};

export async function join(email: string) {
  const caller = connect();
  const id = randomUUID();
  await caller.ask(api.signUp, { body: { id, email, password: PASSWORD, language: 'bg' } });
  const { tools, token } = worker();
  await answerProof(id, tools);
  await caller.ask(api.confirmSignUp, { body: { token: token(), password: PASSWORD } });
  return caller;
}

/** Joins with all that somebody needs whom our team wants to have. */
async function joinWithApp(email: string, name: string) {
  const caller = await join(email);
  await caller.ask(api.fillInProfile, { body: { name, bornOn: '1980-05-24' } });
  const { key } = await caller.ask(api.addAuthenticator);
  await caller.ask(api.confirmAuthenticator, { body: { code: shownByApp(key, new Date()) } });
  return caller;
}

/** Ana, who is an admin, and Boyan, who has an ordinary account. */
export async function people() {
  const [ana, boyan] = [await joinWithApp(ANA, 'Ана Примерова'), await join(BOYAN)];
  await makeAdmin(ANA, worker().tools);
  return { ana, boyan };
}

/** Iva, whom an admin makes a moderator. */
export async function moderator(admin: ReturnType<typeof connect>) {
  const iva = await joinWithApp(IVA, 'Ива Примерова');
  const { member } = await admin.ask(api.findMember, { body: { by: 'email', email: IVA } });
  const params = { id: member?.id ?? '', role: 'moderator' } as const;
  await admin.ask(api.giveRole, { params });
  return iva;
}

/** Asks the way somebody would who writes their own requests: our own caller refuses such a body. */
export const send = (
  who: ReturnType<typeof connect>,
  method: string,
  path: string,
  body?: object,
) =>
  bring(
    new Request(`https://example.test/api/v1/staff/${path}`, {
      method,
      headers: { cookie: who.cookies(), 'content-type': 'application/json' },
      ...(body && { body: JSON.stringify(body) }),
    }),
  );
