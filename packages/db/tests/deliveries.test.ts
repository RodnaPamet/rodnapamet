import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { openDeliveries } from '../src/deliveries.ts';
import type { PrismaClient } from '../src/generated/client.ts';
import { emit, type Delivery, type NewEvent } from '../src/index.ts';
import { PLANTERS } from './planters.ts';
import { newMember, testDatabase, type TestDatabase } from './setup/database.ts';

const A = randomUUID();
const B = randomUUID();
const WANTED = [{ consumer: 'search', event: 'village.renamed' } as const];
const BROKEN = { name: 'Error', at: ['at a.ts:1:1'] };

const renamed = (about: string, data = {}): NewEvent => ({ name: 'village.renamed', about, data });
const happen = (db: TestDatabase, ...events: NewEvent[]) =>
  db.withViewer(newMember(), (tx) => emit(tx, ...events));

/** Takes one for "search", and fails the test if there is none. */
async function take({ deliveries }: TestDatabase, leaseSeconds = 60): Promise<Delivery> {
  const delivery = await deliveries.take(['search'], leaseSeconds);
  if (!delivery) throw new Error('There was nothing to take.');
  return delivery;
}

/** Lets time pass for everything that waits. */
const later = ({ admin }: TestDatabase, seconds: number) =>
  admin.query('UPDATE delivery SET due_at = due_at - make_interval(secs => $1)', [seconds]);

describe('an event', () => {
  it('goes out exactly when its transaction is kept', async () => {
    const db = await testDatabase();
    await expect(
      db.withViewer(newMember(), async (tx) => {
        await emit(tx, renamed(A));
        throw new Error('changed my mind');
      }),
    ).rejects.toThrow('changed my mind');
    expect(await db.deliveries.spread(WANTED)).toBe(0);
    await happen(db, renamed(A));
    expect(await db.deliveries.spread(WANTED)).toBe(1);
  });

  it('says what changed, by whom, and nothing about people', async () => {
    const db = await testDatabase();
    const ana = newMember();
    await db.withViewer(ana, (tx) => emit(tx, renamed(A, { region: B })));
    await db.withSystem('Test', (tx) => emit(tx, renamed(B)));
    await db.deliveries.spread(WANTED);
    const [first, second] = [await take(db), await take(db)];
    expect(first.event).toEqual({
      id: expect.any(String) as string,
      name: 'village.renamed',
      about: A,
      data: { region: B },
      memberId: ana.id,
      createdAt: expect.any(Date) as Date,
    });
    expect(second.event).not.toHaveProperty('memberId');
  });

  it.each([
    ['a name', { data: { owner: 'Иван Примеров' } }],
    ['a year', { data: { born: 1990 as unknown as string } }],
    ['something inside something', { data: { owner: { id: A } as unknown as string } }],
    ['a list', { data: [A] as unknown as Record<string, string> }],
    ['a name that does not say what changed', { name: 'Village.renamed' as const }],
  ])('with %s is refused by the database', async (_what, wrong) => {
    const db = await testDatabase();
    await expect(happen(db, { ...renamed(A), ...wrong })).rejects.toThrow(/constraint/u);
  });

  it('can not be sent in the name of somebody else', async () => {
    const db = await testDatabase();
    const sql = `INSERT INTO outbox (id, aggregate_type, aggregate_id, name, member_id)
      VALUES ('${A}', 'village', '${A}', 'village.renamed', '${newMember().id}')`;
    await expect(db.as('rodnapamet_app', newMember().id, sql)).rejects.toThrow(
      'row-level security',
    );
  });
});

describe('delivery', () => {
  it('reaches each consumer that wants the event, and nobody else', async () => {
    const db = await testDatabase();
    await happen(db, renamed(A), { name: 'village.closed', about: B });
    const wanted = [...WANTED, { consumer: 'graph', event: 'village.renamed' } as const];
    expect(await db.deliveries.spread(wanted)).toBe(1);
    expect(await db.deliveries.spread(wanted)).toBe(0);
    const taken = await Promise.all(
      ['search', 'graph', 'mail'].map((consumer) => db.deliveries.take([consumer], 60)),
    );
    expect(taken.map((delivery) => delivery?.event.about)).toEqual([A, A, undefined]);
    expect(await db.deliveries.take(['search', 'graph', 'mail'], 60)).toBeUndefined();
  });

  it('waits for a newer worker when this one does not know the event', async () => {
    const db = await testDatabase();
    await happen(db, { name: 'village.closed', about: B }, renamed(A));
    expect(await db.deliveries.spread(WANTED)).toBe(1);
    const newer = [...WANTED, { consumer: 'mail', event: 'village.closed' } as const];
    expect(await db.deliveries.spread(newer)).toBe(1);
    expect((await db.deliveries.take(['mail'], 60))?.event.about).toBe(B);
  });

  it('happens once when many workers spread and take at the same time', async () => {
    const db = await testDatabase({ maxConnections: 8 });
    const things = Array.from({ length: 30 }, () => randomUUID());
    for (const about of things) await happen(db, renamed(about));
    const spread = await Promise.all(Array.from({ length: 8 }, () => db.deliveries.spread(WANTED)));
    expect(spread.reduce((sum, count) => sum + count)).toBe(30);
    const worker = async () => {
      const mine: string[] = [];
      for (;;) {
        const delivery = await db.deliveries.take(['search'], 60);
        if (!delivery) return mine;
        mine.push(delivery.event.about);
      }
    };
    const taken = await Promise.all(Array.from({ length: 8 }, worker));
    expect(taken.flat().toSorted()).toEqual(things.toSorted());
  });

  it('keeps the order for each thing, and does not let one hold up another', async () => {
    const db = await testDatabase();
    await happen(db, renamed(A, { to: A }));
    await happen(db, renamed(A, { to: B }));
    await happen(db, renamed(B));
    await db.deliveries.spread(WANTED);
    const first = await take(db);
    expect(first.event).toMatchObject({ about: A, data: { to: A } });
    expect((await take(db)).event.about).toBe(B);
    // The second about A waits, also while the first is put back after a mistake.
    expect(await db.deliveries.take(['search'], 60)).toBeUndefined();
    await db.deliveries.postpone(first, 0, BROKEN);
    const again = await take(db);
    expect(again.position).toBe(first.position);
    await db.deliveries.finish(again);
    expect((await take(db)).event.data).toEqual({ to: B });
  });

  it('gives out at once what is due now', async () => {
    const db = await testDatabase();
    await happen(db, renamed(A));
    await db.deliveries.spread(WANTED);
    for (let time = 0; time < 20; time += 1) {
      // One transaction is one moment for the database. It writes the time down in whole thousandths of a second.
      await db.withSystem('test', async (tx) => {
        const { take, postpone } = openDeliveries(tx as unknown as PrismaClient);
        const delivery = await take(['search'], 0);
        expect(delivery?.attempt).toBe(2 * time + 1);
        if (delivery) await postpone(delivery, 0, BROKEN);
        expect(await take(['search'], 0)).toMatchObject({ attempt: 2 * time + 2 });
      });
    }
  });

  it('keeps the order also when an earlier transaction is slower', async () => {
    const db = await testDatabase();
    const { promise: written, resolve: write } = Promise.withResolvers<undefined>();
    const { promise: allowed, resolve: allow } = Promise.withResolvers<undefined>();
    const slow = db.withViewer(newMember(), async (tx) => {
      await emit(tx, renamed(A, { to: A }));
      write(undefined);
      await allowed;
    });
    await written;
    const fast = happen(db, renamed(A, { to: B }));
    // Something about another thing does not wait for them.
    await happen(db, renamed(B));
    expect(await db.deliveries.spread(WANTED)).toBe(1);
    allow(undefined);
    await Promise.all([slow, fast]);
    await db.deliveries.spread(WANTED);
    expect((await take(db)).event.about).toBe(B);
    const first = await take(db);
    expect(first.event.data).toEqual({ to: A });
    await db.deliveries.finish(first);
    expect((await take(db)).event.data).toEqual({ to: B });
  });

  it('never makes two transactions wait for each other', async () => {
    const db = await testDatabase({ maxConnections: 4 });
    await Promise.all(
      Array.from({ length: 12 }, (_, turn) =>
        happen(db, ...(turn % 2 ? [renamed(A), renamed(B)] : [renamed(B), renamed(A)])),
      ),
    );
    expect(await db.deliveries.spread(WANTED)).toBe(24);
  });
});

describe('a worker that goes silent', () => {
  it('loses the event to another one after the lease, and can not finish it any more', async () => {
    const db = await testDatabase();
    await happen(db, renamed(A));
    await db.deliveries.spread(WANTED);
    const lost = await take(db);
    expect(lost.attempt).toBe(1);
    await later(db, 60);
    const mine = await take(db);
    expect(mine).toMatchObject({ position: lost.position, attempt: 2 });
    for (const late of [
      db.deliveries.renew(lost, 60),
      db.deliveries.postpone(lost, 0, BROKEN),
      db.deliveries.giveUp(lost, BROKEN),
      db.deliveries.finish(lost),
    ]) {
      expect(await late).toBe(false);
    }
    expect(await db.deliveries.finish(mine)).toBe(true);
  });

  it('keeps it for as long as it renews the lease', async () => {
    const db = await testDatabase();
    await happen(db, renamed(A));
    await db.deliveries.spread(WANTED);
    const mine = await take(db, 1);
    expect(await db.deliveries.renew(mine, 120)).toBe(true);
    await later(db, 60);
    expect(await db.deliveries.take(['search'], 60)).toBeUndefined();
    expect(await db.deliveries.finish(mine)).toBe(true);
  });
});

describe('work that keeps failing', () => {
  it('waits for the pause', async () => {
    const db = await testDatabase();
    await happen(db, renamed(A));
    await db.deliveries.spread(WANTED);
    await db.deliveries.postpone(await take(db), 60, BROKEN);
    expect(await db.deliveries.take(['search'], 60)).toBeUndefined();
    await later(db, 60);
    expect((await take(db)).attempt).toBe(2);
  });

  it('is kept until somebody plays it again, and what follows waits for it', async () => {
    const db = await testDatabase();
    await happen(db, renamed(A, { to: A }));
    await happen(db, renamed(A, { to: B }));
    await db.deliveries.spread(WANTED);
    const failed = await take(db);
    expect(await db.deliveries.giveUp(failed, BROKEN)).toBe(true);
    await later(db, 1e9);
    expect(await db.deliveries.take(['search'], 60)).toBeUndefined();
    expect(await db.deliveries.failures()).toEqual([
      {
        consumer: 'search',
        position: failed.position,
        name: 'village.renamed',
        about: A,
        attempts: 1,
        failedAt: expect.any(Date) as Date,
        broken: BROKEN,
      },
    ]);
    expect(await db.deliveries.replay('search', failed.position + 1)).toBe(false);
    expect(await db.deliveries.replay('search', failed.position)).toBe(true);
    expect(await db.deliveries.failures()).toEqual([]);
    const again = await take(db);
    expect(again).toMatchObject({ position: failed.position, attempt: 1 });
    await db.deliveries.finish(again);
    expect((await take(db)).event.data).toEqual({ to: B });
  });
});

describe('what is late', () => {
  const PATIENCE = [
    { consumer: 'search', duty: 'texts', seconds: 600 },
    { consumer: 'post', duty: 'letters', seconds: 60 },
  ];
  const older = ({ admin }: TestDatabase, seconds: number) =>
    admin.query('UPDATE outbox SET created_at = created_at - make_interval(secs => $1)', [seconds]);

  it('is what has waited for longer than its consumer may take', async () => {
    const db = await testDatabase();
    await happen(db, renamed(A), renamed(B));
    await db.deliveries.spread([...WANTED, { consumer: 'post', event: 'village.renamed' }]);
    expect(await db.deliveries.late(PATIENCE)).toEqual([]);

    await older(db, 61);
    expect(await db.deliveries.late(PATIENCE)).toEqual(['letters']);
    await older(db, 540);
    expect(await db.deliveries.late(PATIENCE)).toEqual(['letters', 'texts']);
  });

  it('is not what somebody works on, until that takes very long as well', async () => {
    const db = await testDatabase();
    await happen(db, renamed(A));
    await db.deliveries.spread(WANTED);
    const held = await take(db);
    await older(db, 3590);
    expect(await db.deliveries.late(PATIENCE)).toEqual([]);
    await older(db, 20);
    expect(await db.deliveries.late(PATIENCE)).toEqual(['texts']);
    await db.deliveries.finish(held);
    expect(await db.deliveries.late(PATIENCE)).toEqual([]);
  });

  it('is what a worker held when it died, and what waits for another attempt', async () => {
    const db = await testDatabase();
    await happen(db, renamed(A));
    await db.deliveries.spread(WANTED);
    const held = await take(db);
    await older(db, 601);
    await later(db, 61);
    expect(await db.deliveries.late(PATIENCE)).toEqual(['texts']);
    await db.deliveries.postpone(held, 3600, BROKEN);
    expect(await db.deliveries.late(PATIENCE)).toEqual(['texts']);
  });

  it('is what was given up, from the first moment', async () => {
    const db = await testDatabase();
    await happen(db, renamed(A));
    await db.deliveries.spread(WANTED);
    await db.deliveries.giveUp(await take(db), BROKEN);
    expect(await db.deliveries.late(PATIENCE)).toEqual(['failures']);
    await older(db, 86_400);
    expect(await db.deliveries.late(PATIENCE)).toEqual(['failures']);
  });

  it('is what nobody here knows, after an hour', async () => {
    const db = await testDatabase();
    await happen(db, renamed(A));
    await older(db, 3590);
    expect(await db.deliveries.late(PATIENCE)).toEqual([]);
    await older(db, 20);
    expect(await db.deliveries.late(PATIENCE)).toEqual(['rest']);
    await db.deliveries.spread(WANTED);
    expect(await db.deliveries.late([])).toEqual(['rest']);
  });
});

describe('tidying', () => {
  it('removes what is old, and never an event that somebody still needs', async () => {
    const db = await testDatabase();
    await happen(db, renamed(A), renamed(B), { name: 'village.closed', about: A });
    await db.deliveries.spread(WANTED);
    await db.deliveries.finish(await take(db));
    await db.admin.query(`UPDATE outbox SET delivered_at = now() - interval '8 days'`);
    await happen(db, { name: 'village.closed', about: B });
    await db.requests.count('ana', 60);
    await db.admin.query(`UPDATE rate_limit SET resets_at = now() - interval '1 second'`);
    await db.requests.count('boris', 60);
    await db.requests.begin(newMember(), 'key', 'hash');
    await db.admin.query(`UPDATE idempotency_key SET expires_at = now() - interval '1 second'`);
    await PLANTERS['contact_message']?.(db, newMember());
    await db.admin.query(`UPDATE contact_message SET created_at = now() - interval '31 days'`);
    await PLANTERS['contact_message']?.(db, newMember());
    const proofs = ['address_proof', 'phone_code', 'identity_code', 'contact_code', 'half_session'];
    for (const proof of proofs) {
      await PLANTERS[proof]?.(db, newMember());
      await db.admin.query(`UPDATE ${proof} SET created_at = now() - interval '25 hours'`);
      await PLANTERS[proof]?.(db, newMember());
    }
    await PLANTERS['account_notice']?.(db, newMember());
    await db.admin.query(`UPDATE account_notice SET created_at = now() - interval '8 days'`);
    await PLANTERS['account_notice']?.(db, newMember());
    await PLANTERS['authenticator']?.(db, newMember());
    await db.admin.query(`UPDATE authenticator SET confirmed_at = NULL, last_step = NULL`);
    await PLANTERS['authenticator']?.(db, newMember());
    await db.admin.query(`UPDATE authenticator SET created_at = now() - interval '25 hours'`);
    await PLANTERS['former_contact']?.(db, newMember());
    await db.admin.query(`UPDATE former_contact SET until = now() - interval '25 hours'`);
    await PLANTERS['former_contact']?.(db, newMember());
    await db.admin.query(`UPDATE former_contact SET until = least(until, now())`);
    await PLANTERS['notification_delivery']?.(db, newMember());
    await db.admin.query(`UPDATE notification SET created_at = now() - interval '366 days'`);
    await db.admin.query(`UPDATE notification_round SET made_at = now() - interval '31 days'`);
    await PLANTERS['notification_delivery']?.(db, newMember());
    await PLANTERS['session']?.(db, newMember());
    await db.admin.query(`UPDATE session SET expires_at = now() - interval '1 second'`);
    await db.admin.query(
      `INSERT INTO audit_log (id, action, member_id, created_at)
       VALUES (gen_random_uuid(), 'done.new', $1, now() - interval '4 years'),
         (gen_random_uuid(), 'done.old', $1, now() - interval '61 months'),
         (gen_random_uuid(), 'noted.new', NULL, now() - interval '11 months'),
         (gen_random_uuid(), 'noted.old', NULL, now() - interval '13 months')`,
      [A],
    );

    await db.deliveries.tidy();
    const { rows } = await db.admin.query('SELECT name FROM outbox ORDER BY position');
    expect(rows).toEqual([{ name: 'village.renamed' }, { name: 'village.closed' }]);
    expect((await db.admin.query('SELECT bucket FROM rate_limit')).rows).toEqual([
      { bucket: 'boris' },
    ]);
    expect((await db.admin.query('SELECT key FROM idempotency_key')).rowCount).toBe(0);
    expect((await db.admin.query('SELECT id FROM contact_message')).rowCount).toBe(1);
    const news = ['notification', 'notification_round', 'notification_delivery'];
    for (const kept of [...proofs, ...news, 'account_notice']) {
      expect([kept, (await db.admin.query(`SELECT FROM ${kept}`)).rowCount]).toEqual([kept, 1]);
    }
    expect(
      (await db.admin.query('SELECT confirmed_at IS NULL AS open FROM authenticator')).rows,
    ).toEqual([{ open: false }]);
    expect((await db.admin.query('SELECT id FROM former_contact')).rowCount).toBe(1);
    expect((await db.admin.query('SELECT id FROM session')).rowCount).toBe(0);
    const acts = await db.admin.query('SELECT action FROM audit_log ORDER BY action');
    expect(acts.rows).toEqual([{ action: 'done.new' }, { action: 'noted.new' }]);
  });
});
