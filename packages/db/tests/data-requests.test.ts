import { randomUUID } from 'node:crypto';
import { VISITOR } from '@rodnapamet/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  emit,
  eraseMember,
  holdMember,
  type SystemTransaction,
  type ViewerTransaction,
} from '../src/index.ts';
import { emailOf, plantEverywhere, PLANTERS } from './planters.ts';
import { newMember, testDatabase, type TestDatabase } from './setup/database.ts';

let db: TestDatabase;
beforeEach(async () => {
  db = await testDatabase();
});

const request = () => ({
  id: randomUUID(),
  createdAt: new Date(),
  name: 'Ана',
  email: 'ana@example.org',
  language: 'bg' as const,
  subject: 'self' as const,
  wish: 'copy' as const,
  details: 'Някой ме е вписал в дървото си.',
});
const ask = (data: ReturnType<typeof request>) => (tx: ViewerTransaction) =>
  tx.dataRequest.createMany({ data, skipDuplicates: true });

const onTime = (moment = new Date()) => ({ confirmedAt: moment, answerBy: moment });
const answered = (moment = new Date()) => ({
  closedAt: moment,
  closedBy: randomUUID(),
  outcome: 'done' as const,
  answer: 'Ето го.',
});
const change = (data: Parameters<SystemTransaction['dataRequest']['updateMany']>[0]['data']) =>
  db.withSystem('Test', (tx) => tx.dataRequest.updateMany({ data }));
const left = async () =>
  (await db.admin.query<{ id: string }>('SELECT id FROM data_request')).rows.map(({ id }) => id);

describe('a request about personal data', () => {
  it('can be sent by everyone, and counts once when it is sent twice', async () => {
    const first = request();
    expect((await db.withViewer(VISITOR, ask(first))).count).toBe(1);
    expect((await db.withViewer(newMember(), ask(request()))).count).toBe(1);
    const again = ask({ ...first, details: 'Друго' });
    expect((await db.withViewer(VISITOR, again)).count).toBe(0);
    expect(await left()).toHaveLength(2);
  });

  it('is not for the eyes of visitors and members, not even of whoever sent it', async () => {
    const read = (tx: ViewerTransaction) => tx.dataRequest.findMany({ take: 1 });
    await expect(db.withViewer(VISITOR, read)).rejects.toThrow(/permission denied/u);
    await expect(db.withViewer(newMember(), read)).rejects.toThrow(/permission denied/u);
  });

  it('cannot arrive with its own answer', async () => {
    const send = (tx: ViewerTransaction) =>
      tx.dataRequest.createMany({ data: { ...request(), ...onTime() } });
    await expect(db.withViewer(VISITOR, send)).rejects.toThrow(/permission denied/u);
  });

  it('keeps the words of whoever asked', async () => {
    await db.withViewer(VISITOR, ask(request()));
    await expect(change({ details: 'Друго' })).rejects.toThrow(/permission denied/u);
    await expect(change({ email: 'boris@example.org' })).rejects.toThrow(/permission denied/u);
  });

  it('is announced by visitors', async () => {
    const event = { name: 'data_request.sent', about: randomUUID() } as const;
    await db.withViewer(VISITOR, (tx) => emit(tx, event));
    const other = { ...event, name: 'data_request.confirmed' } as const;
    await expect(db.withViewer(VISITOR, (tx) => emit(tx, other))).rejects.toThrow(
      /row-level security/u,
    );
  });
});

describe('the database refuses', () => {
  beforeEach(() => db.withViewer(VISITOR, ask(request())));

  it('an answer before somebody has shown that the address is theirs', async () => {
    await expect(change(answered())).rejects.toThrow(/is_answered_when_confirmed/u);
    const extended = {
      extendedAt: new Date(),
      extendedBy: randomUUID(),
      extendedBecause: 'Защото',
    };
    await expect(change(extended)).rejects.toThrow(/is_answered_when_confirmed/u);
  });

  it('an answer without somebody of the team, and more time without a reason', async () => {
    await change(onTime());
    await expect(change({ closedAt: new Date() })).rejects.toThrow(/is_closed_by_somebody/u);
    await expect(change({ extendedAt: new Date() })).rejects.toThrow(/is_extended_by_somebody/u);
  });

  it('to lose one that waits for our answer', async () => {
    const forget = () => db.withSystem('Test', (tx) => tx.dataRequest.deleteMany());
    await change(onTime());
    expect((await forget()).count).toBe(0);
    await change(answered());
    expect((await forget()).count).toBe(1);
  });
});

it.each([
  ['of others', { subject: 'deceased' as const }],
  ['of whoever asks', { personName: 'Борис' }],
])('names the person only if it is about the data of another: %s', async (_, about) => {
  await expect(
    db.withViewer(VISITOR, (tx) => tx.dataRequest.createMany({ data: { ...request(), ...about } })),
  ).rejects.toThrow(/names_another_person/u);
});

describe('how long we keep a request', () => {
  const days = (count: number) => new Date(Date.now() - count * 86_400_000);

  async function plant(createdAt: Date, becomes: object = {}): Promise<string> {
    const data = { ...request(), createdAt };
    await db.withViewer(VISITOR, ask(data));
    await db.withSystem('Test', (tx) =>
      tx.dataRequest.updateMany({ where: { id: data.id }, data: becomes }),
    );
    return data.id;
  }

  it('is a week and a day without a click, and two years after the answer', async () => {
    await plant(days(8.1));
    const waitsForAClick = await plant(days(7.9));
    await plant(days(800), { ...onTime(days(799)), ...answered(days(732)) });
    const answeredLater = await plant(days(800), { ...onTime(days(799)), ...answered(days(729)) });
    const neverAnswered = await plant(days(800), onTime(days(799)));

    await db.deliveries.tidy();

    const kept = [waitsForAClick, answeredLater, neverAnswered];
    expect((await left()).toSorted()).toEqual(kept.toSorted());
  });
});

it('stays when an account goes, as long as it waits for our answer', async () => {
  const ana = newMember();
  await plantEverywhere(db, ana);
  const waiting = { ...request(), email: emailOf(ana) };
  await db.withViewer(VISITOR, ask({ ...request(), email: emailOf(ana) }));
  await PLANTERS['data_request']?.(db, newMember());
  await db.withViewer(VISITOR, ask(waiting));
  await db.withSystem('Test', (tx) =>
    tx.dataRequest.updateMany({ where: { id: waiting.id }, data: onTime() }),
  );

  await db.withSystem('Test', async (tx) => {
    const held = await holdMember(tx, { id: ana.id });
    if (held) await eraseMember(tx, held, new Date());
  });

  const { rows } = await db.admin.query<{ id: string }>(
    'SELECT id FROM data_request WHERE email = $1',
    [emailOf(ana)],
  );
  expect(rows).toEqual([{ id: waiting.id }]);
  expect(await left()).toHaveLength(2);
});
