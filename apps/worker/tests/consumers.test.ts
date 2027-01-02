import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import {
  goToProvider,
  openAccount,
  openRecovery,
  replacePassword,
  signInWithCode,
  signInWithProvider,
  wishForAccount,
  wishForCode,
  wishForPassword,
} from '@rodnapamet/core/accounts';
import {
  addressesOf,
  beginFile,
  beginItem,
  finishFile,
  fingerprintOf,
  keepDraft,
  removeFile,
  sendItem,
  type ItemDraft,
} from '@rodnapamet/core/archive';
import { receiveContactMessage } from '@rodnapamet/core/contact';
import { confirmRequest, receiveRequest } from '@rodnapamet/core/data-requests';
import { gatherNotifications } from '@rodnapamet/core/notifications';
import { sendReport } from '@rodnapamet/core/reports';
import { openProviders } from '@rodnapamet/core/providers';
import {
  madeUpPhoto,
  memoryPost,
  memoryQuarantine,
  memorySms,
  recordConsents,
  testClock,
  testProviders,
} from '@rodnapamet/core/testing';
import {
  emit,
  takeBackConsent,
  type Contact,
  type DeliveredEvent,
  type SystemTransaction,
} from '@rodnapamet/db';
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { VISITOR } from '@rodnapamet/domain';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { CONSUMERS, type Consumer } from '../src/consumer.ts';
import { startWorker } from '../src/worker.ts';
import { testTools } from './tools.ts';
import { expectTwiceIsOnce } from './twice.ts';

/** For each consumer an event that makes it do something, after preparing the database for it. */
const EXAMPLES: Record<string, (db: TestDatabase) => Promise<DeliveredEvent>> = {
  'hand-over-contact-message': async (db) => example(await contactMessage(db)),
  'acknowledge-contact-message': async (db) => example(await contactMessage(db)),
  'answer-address-proof': async (database) => {
    const id = randomUUID();
    const wish = { id, email: 'ana@example.org', language: 'bg' } as const;
    await wishForPassword(wish, { ...testTools(), database });
    return example(id);
  },
  'tell-of-new-password': async (db) => example(await memberWithNewPassword(db)),
  'send-phone-code': async (database) => {
    const id = randomUUID();
    await wishForCode({ id, phone: '+359881234567', language: 'bg' }, { ...testTools(), database });
    return example(id);
  },
  'send-identity-code': async (database) => {
    const { clock } = testTools();
    const { keys, fetch, agree } = await testProviders(clock.now);
    const returnTo = 'https://example.test/api/v1/provider-visits/returns';
    const providers = openProviders({ keys, returnTo, clock, fetch });
    const tools = { ...testTools(), database, providers };

    const { address, ticket } = goToProvider({ provider: 'google', language: 'bg' }, tools);
    const visit = agree(address, { sub: '1', email: 'ana@example.org', email_verified: true });
    const device = { kind: 'web', name: '' } as const;
    await signInWithProvider(visit, ticket, device, tools);
    const { id } = await database.withSystem('Look for the code', (tx) =>
      tx.identityCode.findFirstOrThrow(),
    );
    return example(id);
  },
  'send-contact-code': async (db) => example(await contactCode(db, { email: 'b@example.org' })),
  'text-contact-code': async (db) => example(await contactCode(db, { phone: '+359881234567' })),
  'tell-of-new-contact': async (db) => example(await formerContact(db)),
  'text-of-new-contact': async (db) => example(await formerContact(db)),
  'tell-of-second-step': async (db) => example(await accountNotice(db, await member(db))),
  'text-of-second-step': async (db) =>
    example(await accountNotice(db, await member(db, { phone: '+359881234567' }))),
  'tell-of-recovery': async (db) => example(await recoveryNotice(db, { email: 'ana@example.org' })),
  'letter-of-notifications': async (db) => example(await notifications(db)),
  'text-of-recovery': async (db) => example(await recoveryNotice(db, { phone: '+359881234567' })),
  'send-consent-slip': async (db) => example(await consentSlip(db)),
  'note-erased-member': () => Promise.resolve(example(randomUUID())),
  'note-ended-consent': async (db) => example(await endedConsent(db)),
  'check-file': async (db) => example((await arrivedFile(db)).id),
  'hide-places': async (db) => example(await hiddenPlace(db)),
  'read-file': async (db) => example(await askedFile(db)),
  'hear-file': async (db) => example(await recordingToHear(db)),
  'settle-item': async (db) => example(await sentItem(db)),
  'index-item': async (db) => example(await publishedItem(db)),
  'remove-file': () => Promise.resolve(example()),
  'ask-to-confirm-data-request': async (db) => example(await dataRequest(db)),
  'hand-over-data-request': async (db) => example(await dataRequest(db, CONFIRMED)),
  'acknowledge-data-request': async (db) => example(await dataRequest(db, CONFIRMED)),
  'tell-of-more-time': async (db) =>
    example(
      await dataRequest(db, {
        ...CONFIRMED,
        extendedAt: NOW,
        extendedBy: randomUUID(),
        extendedBecause: 'Търсим в хартиения архив.',
      }),
    ),
  'bring-answer': async (db) =>
    example(
      await dataRequest(db, {
        ...CONFIRMED,
        closedAt: NOW,
        closedBy: randomUUID(),
        outcome: 'done',
        answer: 'Готово.',
      }),
    ),
  'hand-over-report': async (db) => example(await report(db)),
  'acknowledge-report': async (db) => example(await report(db)),
  'note-removed-item': async () => Promise.resolve(example()),
  'hand-over-seal': async (db) => {
    const id = randomUUID();
    await db.admin.query(
      `INSERT INTO item_seal (item_id, member_id, sealed_at, sealed_by, explanation, kept, files, keep_until)
       VALUES ($1, gen_random_uuid(), now(), gen_random_uuid(), 'Something for the police alone.', '{}', '{}',
         now() + interval '1 year')`,
      [id],
    );
    return example(id);
  },
  'send-answer-to-report': async (db) => example(await answeredReport(db)),
  'hand-over-objection': async (db) => {
    const id = await answeredReport(db);
    await db.admin.query(
      "UPDATE report SET objected_at = now(), objection = 'Не е така.' WHERE id = $1",
      [id],
    );
    return example(id);
  },
};

async function consentSlip(database: TestDatabase) {
  const heardBy = { kind: 'member', id: await member(database) } as const;
  const slipId = randomUUID();
  const photo = {
    id: randomUUID(),
    purpose: 'photo',
    thingId: randomUUID(),
    textVersion: 1,
  } as const;
  await recordConsents(
    heardBy,
    { slipId, language: 'bg', way: 'signed', phone: '+359881234567', consents: [photo] },
    { ...testTools(), database },
  );
  return slipId;
}

async function endedConsent(database: TestDatabase) {
  const slipId = await consentSlip(database);
  const { id: consentId } = await database.withSystem('Look for the consent', (tx) =>
    tx.consent.findFirstOrThrow({ where: { slipId } }),
  );
  const at = testTools().clock.now();
  await database.withSystem('Prepare a test', (tx) =>
    takeBackConsent(tx, { consentId, at, way: 'code' }),
  );
  return consentId;
}

const PHOTO = madeUpPhoto();
const FACTS: ItemDraft = {
  ...{ kind: 'photo', title: 'Жътва край реката', description: null, dated: null, date: null },
  ...{ settlements: [], holder: 'contributor', institution: null, source: null },
  ...{ rights: 'own_work', rightsNote: null, language: null, showsLiving: false, mentions: [] },
};

/** A photograph that a member has sent as the site does it, and the storage in which it lies. */
async function arrivedFile(database: TestDatabase) {
  const clock = testClock();
  const quarantine = memoryQuarantine(clock);
  const tools = { ...testTools(clock), quarantine, database };
  const ana = { kind: 'member', id: await member(database) } as const;
  const item = await beginItem(ana, { kind: 'photo' }, tools);
  const read = await fingerprintOf(Readable.from([PHOTO]));
  const fingerprint = read.fingerprint.toString('hex');
  const photo = { item, type: 'image/jpeg', size: PHOTO.length, fingerprint } as const;
  const { id } = await beginFile(ana, photo, tools);
  const [part] = await addressesOf(ana, { file: id, parts: [1] }, tools);
  await quarantine.receive(part?.address ?? '', PHOTO);
  await finishFile(ana, id, tools);
  return { ...{ ana, item, id }, tools };
}

/** The item of such a photograph, which waits for a decision. */
async function sentItem(database: TestDatabase) {
  const { ana, item, id, tools } = await arrivedFile(database);
  await keepDraft(ana, item, FACTS, tools);
  await sendItem(ana, item, tools);
  await database.admin.query(
    `UPDATE archive_file SET state = 'ready', checked_at = now() WHERE id = $1`,
    [id],
  );
  return item;
}

/** One that everybody sees. */
async function publishedItem(database: TestDatabase) {
  const item = await sentItem(database);
  await database.admin.query(
    'UPDATE archive_file SET width = 900, height = 600 WHERE item_id = $1',
    [item],
  );
  for (const state of ['processing', 'in_review', 'published']) {
    await database.admin.query(
      `UPDATE archive_item SET state = $2::item_state, published_at = now() WHERE id = $1`,
      [item, state],
    );
  }
  return item;
}

/** Somebody without an account says that something is wrong with it. */
async function report(database: TestDatabase) {
  const item = await publishedItem(database);
  const id = randomUUID();
  const said = { kind: 'mistake', explanation: 'Селото на снимката е друго.' } as const;
  const sender = { email: 'vera@example.org', language: 'bg' } as const;
  await sendReport({ id, item, ...said, ...sender, isTrue: true }, { ...testTools(), database });
  return id;
}

async function answeredReport(database: TestDatabase) {
  const id = await report(database);
  await database.admin.query(
    `UPDATE report SET answered_at = now(), answered_by = $2, outcome = 'unfounded', answer = 'Проверихме го.'
     WHERE id = $1`,
    [id, await member(database, { email: 'iva@example.org' })],
  );
  return id;
}

/** A picture with somebody in it whom others shall not see. */
async function hiddenPlace(database: TestDatabase) {
  const { ana, item, id, tools } = await arrivedFile(database);
  await database.admin.query(
    `UPDATE archive_file SET state = 'ready', checked_at = now(), width = 900, height = 600
     WHERE id = $1`,
    [id],
  );
  const hidden = [{ file: id, places: [{ x: 500, y: 300, radius: 40 }] }];
  await keepDraft(ana, item, { ...FACTS, showsLiving: true, hidden }, tools);
  return id;
}

/** A page so small that there is one copy of it, and somebody wants to know what is written on it. */
async function askedFile(database: TestDatabase) {
  const { id } = await arrivedFile(database);
  await database.admin.query(
    `UPDATE archive_file SET state = 'ready', checked_at = now(), width = 400, height = 300,
     reading = 'asked' WHERE id = $1`,
    [id],
  );
  return id;
}

/** A recording that nobody wants to write down by hand. */
async function recordingToHear(database: TestDatabase) {
  const { id } = await arrivedFile(database);
  await database.admin.query(
    `UPDATE archive_file SET state = 'ready', checked_at = now(), seconds = 60, wave = '\\x01',
     heard_until = 0 WHERE id = $1`,
    [id],
  );
  return id;
}

const stateOf = (database: TestDatabase, id: string) =>
  database.withSystem('Look at a file', async (tx) => {
    const file = await tx.archiveFile.findUnique({ where: { id }, select: { state: true } });
    return file?.state;
  });

async function recoveryNotice(db: TestDatabase, contact: Contact) {
  const memberId = await member(db, contact);
  const claimed = { email: 'new@example.org' };
  const lost = { memberId, contact: claimed, check: 'seen', by: randomUUID() } as const;
  await db.withSystem('Prepare a test', (tx) => openRecovery(tx, lost, testTools().clock.now()));
  const { id } = await db.withSystem('Look for the notice', (tx) =>
    tx.recoveryNotice.findFirstOrThrow(),
  );
  return id;
}

async function notifications(db: TestDatabase) {
  await plantAreas(db);
  const memberId = await member(db, { email: 'ana@example.org' });
  const { clock } = testTools();
  await db.withSystem('Prepare a test', async (tx) => {
    const id = randomUUID();
    await tx.notification.createMany({
      data: { id, memberId, kind: 'place_declined', settlement: '12', createdAt: clock.now() },
    });
    await tx.notificationDelivery.createMany({
      data: { notificationId: id, memberId, channel: 'email', dueAt: clock.now() },
    });
  });
  await gatherNotifications({ database: db, clock: testTools().clock });
  const { id } = await db.withSystem('Look for the letter', (tx) =>
    tx.notificationRound.findFirstOrThrow(),
  );
  return id;
}

async function accountNotice(db: TestDatabase, memberId: string) {
  const id = randomUUID();
  const createdAt = testTools().clock.now();
  await db.withSystem('Prepare a test', (tx) =>
    tx.accountNotice.createMany({ data: { id, memberId, createdAt, kind: 'code_used' } }),
  );
  return id;
}

async function contactCode(db: TestDatabase, contact: Contact) {
  const memberId = await memberWithNewPassword(db);
  const id = randomUUID();
  const createdAt = testTools().clock.now();
  await db.withViewer({ kind: 'member', id: memberId }, (tx) =>
    tx.contactCode.createMany({ data: { id, memberId, createdAt, ...contact } }),
  );
  return id;
}

async function formerContact(db: TestDatabase) {
  const memberId = await memberWithNewPassword(db);
  const id = randomUUID();
  const createdAt = testTools().clock.now();
  const before = { email: 'ana@example.org', phone: '+359881234567' };
  await db.withSystem('Prepare a test', (tx) =>
    tx.formerContact.create({
      data: { id, memberId, createdAt, until: createdAt, changed: 'phone', ...before },
    }),
  );
  return id;
}

async function member(db: TestDatabase, contact: Contact = { email: 'ana@example.org' }) {
  const id = randomUUID();
  const createdAt = testTools().clock.now();
  await db.withSystem('Prepare a test', (tx) =>
    tx.member.createMany({ data: { id, createdAt, language: 'bg', ...contact } }),
  );
  return id;
}

async function memberWithNewPassword(db: TestDatabase) {
  const memberId = await member(db);
  const changedAt = testTools().clock.now();
  await db.withSystem('Prepare a test', (tx) =>
    tx.password.createMany({ data: { memberId, hash: '$argon2id$', changedAt } }),
  );
  return memberId;
}

async function contactMessage(db: TestDatabase) {
  const id = randomUUID();
  await receiveContactMessage(db, VISITOR, {
    id,
    name: 'Ана',
    email: 'ana@example.org',
    text: 'Здравейте!',
    language: 'bg',
  });
  return id;
}

const NOW = testTools().clock.now();
const CONFIRMED = { confirmedAt: NOW, answerBy: new Date('2027-04-01') };

type Change = Parameters<SystemTransaction['dataRequest']['updateMany']>[0]['data'];

/** What somebody without an account asks about their data, and what has become of it since. */
async function dataRequest(database: TestDatabase, change: Change = {}) {
  const id = randomUUID();
  const asked = {
    id,
    name: 'Ана',
    email: 'ana@example.org',
    language: 'bg',
    subject: 'self',
    wish: 'copy',
    details: 'Здравейте!',
  } as const;
  await receiveRequest(VISITOR, asked, { ...testTools(), database });
  await database.withSystem('Prepare a test', (tx) => tx.dataRequest.updateMany({ data: change }));
  return id;
}

const example = (about: string = randomUUID()): DeliveredEvent => ({
  id: randomUUID(),
  name: 'village.renamed',
  about,
  data: {},
  createdAt: new Date(),
});

describe('every consumer', () => {
  it('has an example', () => {
    expect(Object.keys(EXAMPLES).toSorted()).toEqual(CONSUMERS.map(({ name }) => name).toSorted());
  });

  it.each(CONSUMERS)('$name leaves the same after two times as after one', async (consumer) => {
    const db = await testDatabase();
    await expectTwiceIsOnce(db, consumer, (await EXAMPLES[consumer.name]?.(db)) ?? example());
  });
});

describe('a message to us', () => {
  it('reaches the team first, and then whoever wrote it hears so', async () => {
    const database = await testDatabase();
    const post = memoryPost();
    const id = await contactMessage(database);
    const worker = startWorker({
      database,
      tools: { ...testTools(), post },
      consumers: CONSUMERS,
      log: () => undefined,
      pauseMs: 10,
    });
    onTestFinished(() => worker.stop(0));
    await vi.waitFor(() => {
      expect(post.letters).toHaveLength(2);
    });
    expect(post.letters.map(({ to }) => to)).toEqual(['team@example.org', 'ana@example.org']);
    expect(post.letters.map((letter) => letter.id)).toEqual([`${id}.team`, `${id}.sender`]);
  });
});

describe('a file', () => {
  it('is compared with what its owner has announced, after it has arrived', async () => {
    const database = await testDatabase();
    const { id, tools } = await arrivedFile(database);
    const log = () => undefined;
    const worker = startWorker({ database, tools, consumers: CONSUMERS, log, pauseMs: 10 });
    onTestFinished(() => worker.stop(0));

    await vi.waitFor(async () => {
      expect(await stateOf(database, id)).toBe('ready');
    });
  });

  it('gets copies for the pages, which go when it goes', async () => {
    const database = await testDatabase();
    const { ana, id, tools } = await arrivedFile(database);
    const log = () => undefined;
    const worker = startWorker({ database, tools, consumers: CONSUMERS, log, pauseMs: 10 });
    onTestFinished(() => worker.stop(0));
    const copy = () => tools.files.read(`copies/${id}/small`);
    await vi.waitFor(async () => {
      expect(await stateOf(database, id)).toBe('ready');
    });
    expect(await copy()).toMatchObject({ type: 'image/webp' });

    await removeFile(ana, id, tools);

    await vi.waitFor(async () => {
      expect(await copy()).toBeUndefined();
    });
  });

  it('is looked at by others only once it hides what they shall not see', async () => {
    const database = await testDatabase();
    const { ana, item, id, tools } = await arrivedFile(database);
    const log = () => undefined;
    const worker = startWorker({ database, tools, consumers: CONSUMERS, log, pauseMs: 10 });
    onTestFinished(() => worker.stop(0));
    await vi.waitFor(async () => {
      expect(await stateOf(database, id)).toBe('ready');
    });
    const hidden = [{ file: id, places: [{ x: 500, y: 300, radius: 40 }] }];
    await keepDraft(ana, item, { ...FACTS, showsLiving: true, hidden }, tools);

    await sendItem(ana, item, tools);

    await vi.waitFor(async () => {
      const { rows } = await database.admin.query(
        'SELECT item.state, veiled FROM archive_item AS item, archive_file',
      );
      expect(rows).toEqual([{ state: 'in_review', veiled: [500, 300, 40] }]);
    });
  });

  it('has its item looked at by a person as soon as it is ready', async () => {
    const database = await testDatabase();
    const { ana, item, tools } = await arrivedFile(database);
    await keepDraft(ana, item, FACTS, tools);
    await sendItem(ana, item, tools);
    const log = () => undefined;
    const worker = startWorker({ database, tools, consumers: CONSUMERS, log, pauseMs: 10 });
    onTestFinished(() => worker.stop(0));

    await vi.waitFor(async () => {
      const { rows } = await database.admin.query('SELECT state FROM archive_item');
      expect(rows).toEqual([{ state: 'in_review' }]);
    });
  });

  it.each([
    ['no storage', { quarantine: undefined }],
    ['no scanner', { scanner: undefined }],
  ])('waits for somebody to repair a worker that knows %s', async (problem, missing) => {
    const database = await testDatabase();
    const { id, tools } = await arrivedFile(database);
    const { signal } = new AbortController();
    const check = CONSUMERS.find(({ name }) => name === 'check-file');

    await expect(
      check?.handle(example(id), { ...tools, database, signal, ...missing }),
    ).rejects.toThrow(problem);

    expect(await stateOf(database, id)).toBe('arrived');
  });

  it('is given up within the hour when nobody has gone on with it for two weeks', async () => {
    const database = await testDatabase();
    const { id, tools } = await arrivedFile(database);
    await database.admin.query(
      `UPDATE archive_file SET state = 'awaited', arrived_at = NULL,
         begun_at = touched_at - interval '20 days', touched_at = touched_at - interval '15 days'`,
    );
    const worker = startWorker({ database, tools, consumers: [], log: () => undefined });
    onTestFinished(() => worker.stop(0));

    await vi.waitFor(async () => {
      expect(await stateOf(database, id)).toBeUndefined();
    });
  });
});

describe('a request about personal data', () => {
  it('goes to the team once the address is right, and then whoever asked hears so', async () => {
    const database = await testDatabase();
    const post = memoryPost();
    const tools = { ...testTools(), database, post };
    const id = await dataRequest(database);
    const worker = startWorker({
      database,
      tools,
      consumers: CONSUMERS,
      log: () => undefined,
      pauseMs: 10,
    });
    onTestFinished(() => worker.stop(0));
    const kinds = (count: number) =>
      vi.waitFor(() => {
        expect(post.letters).toHaveLength(count);
        return post.letters.map((letter) => letter.id.replace(`${id}.`, ''));
      });
    expect(await kinds(1)).toEqual(['confirm']);
    const token = post.letters[0]?.text.split(/[#\n]/u).find((part) => part.length === 64) ?? '';
    await confirmRequest(token, tools);
    expect(await kinds(3)).toEqual(['confirm', 'team', 'received']);
  });
});

describe('an account', () => {
  it('begins with a letter, and each new password is told in another', async () => {
    const database = await testDatabase();
    const post = memoryPost();
    const tools = { ...testTools(), database, post };
    const worker = startWorker({
      database,
      tools,
      consumers: CONSUMERS,
      log: () => undefined,
      pauseMs: 10,
    });
    onTestFinished(() => worker.stop(0));
    const letter = (count: number) =>
      vi.waitFor(() => {
        expect(post.letters).toHaveLength(count);
        return post.letters.at(-1)?.text ?? '';
      });
    const tokenIn = (text: string) => /#(?<token>[\w-]{64})/u.exec(text)?.groups?.['token'] ?? '';
    const wish = { email: 'ana@example.org', language: 'bg' } as const;
    const [first, second] = ['три синджира роби', 'покарали синджир роби'];

    await wishForAccount({ ...wish, id: randomUUID(), password: first }, tools);
    const device = { kind: 'web', name: '' } as const;
    await openAccount({ token: tokenIn(await letter(1)), password: first }, device, tools);
    await wishForPassword({ ...wish, id: randomUUID() }, tools);
    await replacePassword({ token: tokenIn(await letter(2)), password: second }, tools);

    expect(tokenIn(await letter(3))).toBe('');
    expect(post.letters.map(({ to }) => to)).toEqual(Array(3).fill(wish.email));
  });
});

describe('a code by phone', () => {
  it('arrives as a text message and signs in', async () => {
    const database = await testDatabase();
    const sms = memorySms();
    const tools = { ...testTools(), database, sms };
    const worker = startWorker({
      database,
      tools,
      consumers: CONSUMERS,
      log: () => undefined,
      pauseMs: 10,
    });
    onTestFinished(() => worker.stop(0));
    const id = randomUUID();
    await wishForCode({ id, phone: '+359881234567', language: 'bg' }, tools);
    await vi.waitFor(() => {
      expect(sms.messages).toHaveLength(1);
    });
    const code = sms.messages[0]?.text.slice(-6) ?? '';

    const device = { kind: 'app', name: 'iPhone' } as const;
    expect(await signInWithCode({ id, code }, device, tools)).toHaveProperty('session.token');
  });
});

describe('the proof', () => {
  const consumer = (handle: Consumer['handle']): Consumer => ({
    name: 'test',
    events: ['village.renamed'],
    duty: 'rest',
    handle,
  });
  const emits = consumer((event, { database }) =>
    database.withSystem('Test', (tx) => emit(tx, { name: 'village.seen', about: event.about })),
  );

  it('notices a consumer that does its work twice', async () => {
    const db = await testDatabase();
    await expect(expectTwiceIsOnce(db, emits, example())).rejects.toThrow('to deeply equal');
  });

  it('accepts one that first looks whether it is done', async () => {
    const db = await testDatabase();
    const careful = consumer((event, { database }) =>
      database.withSystem('Test', async (tx) => {
        const seen = { name: 'village.seen', about: event.about } as const;
        const done = await tx.outboxEvent.count({ where: { aggregateId: seen.about } });
        if (done === 0) await emit(tx, seen);
      }),
    );
    await expectTwiceIsOnce(db, careful, example());
  });

  it('does not accept an example in which nothing happens', async () => {
    const db = await testDatabase();
    const idle = consumer(() => Promise.resolve());
    await expect(expectTwiceIsOnce(db, idle, example())).rejects.toThrow('must make the consumer');
  });
});
