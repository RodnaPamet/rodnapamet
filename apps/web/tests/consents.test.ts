import { randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import { answerProof } from '@rodnapamet/core/accounts/letters';
import { recordConsents } from '@rodnapamet/core/consent';
import { sendSlip } from '@rodnapamet/core/consent/slip-message';
import { newestText } from '@rodnapamet/core/consent/texts';
import { memoryPost, memorySms } from '@rodnapamet/core/testing';
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { connect, useDatabase } from './connect.ts';

const LINK_SECRET = 'only for this test, and long enough for it';
const PASSWORD = 'три синджира роби';
const NEWS = { purpose: 'news', textVersion: 1, language: 'bg' } as const;

let database: TestDatabase;

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  vi.stubEnv('RATE_LIMIT_SECRET', 'also only for this test, and long enough');
  vi.stubEnv('LINK_SECRET', LINK_SECRET);
  database = await testDatabase();
  useDatabase(database);
});

/** What the worker needs for its letters and text messages. */
const worker = () => ({
  database,
  clock: { now: () => new Date() },
  linkSecret: LINK_SECRET,
  siteUrl: 'https://example.test',
  teamMailbox: 'team@example.org',
});

/** Somebody with a new account, who has not told us yet how old they are. */
async function join() {
  const { ask } = connect();
  const [id, post] = [randomUUID(), memoryPost()];
  const body = { id, email: 'ana@example.org', password: PASSWORD, language: 'bg' } as const;
  await ask(api.signUp, { body });
  await answerProof(id, { ...worker(), post });
  const token = /#(?<token>[\w-]{64})/u.exec(post.letters[0]?.text ?? '')?.groups?.['token'] ?? '';
  await ask(api.confirmSignUp, { body: { token, password: PASSWORD } });
  return ask;
}

/** Somebody without an account who has agreed to two things, and has the message with their code. */
async function agreeAloud() {
  const { id } = await database.withSystem('Look for the member', (tx) =>
    tx.member.findFirstOrThrow(),
  );
  const slipId = randomUUID();
  const about = (purpose: 'recording' | 'photo') => ({
    ...{ id: randomUUID(), purpose, thingId: randomUUID(), textVersion: 1 },
  });
  const consents = [about('recording'), about('photo')] as const;
  await recordConsents(
    { kind: 'member', id },
    { slipId, language: 'bg', way: 'spoken', phone: '+359881234567', consents },
    worker(),
  );
  const sms = memorySms();
  await sendSlip(slipId, { ...worker(), sms });
  const code = /\d{4} \d{4} \d{4}/u.exec(sms.messages[0]?.text ?? '')?.[0] ?? '';
  return { code, recording: consents[0].id, photo: consents[1].id };
}

describe('a member', () => {
  it('agrees once we know that they are old enough, and takes it back', async () => {
    const ask = await join();
    const id = randomUUID();
    const agreeing = () => ask(api.giveConsent, { body: { id, ...NEWS } });
    await expect(agreeing()).rejects.toMatchObject({ code: 'forbidden', status: 403 });
    await ask(api.fillInProfile, { body: { name: 'Ана Петрова', bornOn: '1950-05-24' } });
    await agreeing();
    expect(await ask(api.listConsents)).toMatchObject({
      consents: [{ id, purpose: 'news', way: 'tap', text: newestText('news', 'bg')?.text }],
    });
    await ask(api.takeBackConsent, { params: { id } });
    expect(await ask(api.listConsents)).toEqual({ consents: [] });
  });

  it('is the only one who can do so', async () => {
    const { ask } = connect();
    const refused = { code: 'unauthenticated', status: 401 };
    const id = randomUUID();
    await expect(ask(api.listConsents)).rejects.toMatchObject(refused);
    await expect(ask(api.giveConsent, { body: { id, ...NEWS } })).rejects.toMatchObject(refused);
    await expect(ask(api.takeBackConsent, { params: { id } })).rejects.toMatchObject(refused);
  });
});

describe('somebody without an account', () => {
  it('sees with the code from the message what they have agreed to, and takes one of it back', async () => {
    await join();
    const { code, recording, photo } = await agreeAloud();
    const { ask } = connect();
    expect((await ask(api.openSlip, { body: { code } })).consents).toHaveLength(2);
    await ask(api.takeBackWithSlip, { body: { code, consent: recording } });
    expect(await ask(api.openSlip, { body: { code } })).toMatchObject({
      language: 'bg',
      consents: [{ id: photo, purpose: 'photo', way: 'spoken' }],
    });
  });

  it('gets our news after confirming the address, and stops it with the code in the letter', async () => {
    const { ask } = connect();
    const [id, post] = [randomUUID(), memoryPost()];
    const wish = { id, email: 'rada@example.org', language: 'bg' } as const;
    expect(await ask(api.askForNews, { body: wish })).toEqual({ id });
    await answerProof(id, { ...worker(), post });
    const { text = '' } = post.letters[0] ?? {};
    const token = /#(?<token>[\w-]{64})/u.exec(text)?.groups?.['token'] ?? '';
    const code = /#(?<code>\d{12})\s/u.exec(text)?.groups?.['code'] ?? '';
    const joining = () => ask(api.joinNews, { body: { token, textVersion: 1, language: 'bg' } });
    expect(await joining()).toEqual({});
    await expect(joining()).rejects.toMatchObject({ code: 'not_found', status: 404 });

    const { consents } = await ask(api.openSlip, { body: { code } });
    expect(consents).toMatchObject([{ purpose: 'news', way: 'tap' }]);
    await ask(api.takeBackWithSlip, { body: { code, consent: consents[0]?.id ?? '' } });
    expect((await ask(api.openSlip, { body: { code } })).consents).toEqual([]);
  });

  it('does not find the slip of somebody else by trying', { timeout: 20_000 }, async () => {
    const guess = (place: number, n: number) =>
      connect({ 'x-forwarded-for': `192.0.2.${place}` }).ask(api.openSlip, {
        body: { code: String(n).padStart(12, '0') },
      });
    for (let n = 1; n <= 20; n += 1) {
      await expect(guess(1, n)).rejects.toMatchObject({ code: 'not_found', status: 404 });
    }
    await expect(guess(1, 21)).rejects.toMatchObject({ code: 'rate_limited', status: 429 });
  });
});
