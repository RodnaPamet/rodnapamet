import { randomUUID } from 'node:crypto';
import { VISITOR, type Viewer } from '@rodnapamet/domain';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DATA_HANDLING,
  endConsentsOfGone,
  holdGiver,
  takeBackConsent,
  type TakenBack,
} from '../src/index.ts';
import { PLANTERS } from './planters.ts';
import { newMember, testDatabase, type TestDatabase } from './setup/database.ts';

const NOW = new Date('2027-03-01T08:00:00Z');
const STORES = Object.entries(DATA_HANDLING).flatMap(([table, handling]) =>
  handling.personal && handling.withdrawn !== 'keep'
    ? [{ table, consent: handling.withdrawn.consent }]
    : [],
);

let db: TestDatabase;
beforeEach(async () => {
  db = await testDatabase();
});

/** A consent by a member, about the news, unless the test says something else. */
async function agree(what: Record<string, unknown> = {}): Promise<string> {
  const row: Record<string, unknown> = {
    ...{ purpose: 'news', text_version: 1, language: 'bg', way: 'tap', given_at: NOW },
    ...('slip_id' in what ? {} : { member_id: newMember().id }),
    ...what,
  };
  const id = randomUUID();
  const columns = Object.keys(row);
  await db.admin.query(
    `INSERT INTO consent (id, ${columns.join(', ')})
     VALUES ($1, ${columns.map((_column, index) => `$${String(index + 2)}`).join(', ')})`,
    [id, ...Object.values(row)],
  );
  return id;
}

/** A slip for somebody without an account. */
async function slip(): Promise<string> {
  const id = randomUUID();
  await db.admin.query(
    `INSERT INTO consent_slip (id, created_at, code_hash, language) VALUES ($1, $2, sha256($3), 'bg')`,
    [id, NOW, Buffer.from(id)],
  );
  return id;
}

/** Writes down that the news go to somebody. */
const reads = (consentId: string, email?: string) =>
  db.admin.query('INSERT INTO news_reader (consent_id, email) VALUES ($1, $2)', [consentId, email]);

const takeBack = (
  consentId: string,
  how: Pick<TakenBack, 'way'> & { takenBy?: string } = { way: 'code' },
) =>
  db.withSystem('test', (tx) => takeBackConsent(tx, { consentId, at: NOW, ...how } as TakenBack));

/** The consents that have ended. */
async function ended(): Promise<ReadonlySet<string>> {
  const { rows } = await db.admin.query<{ consent_id: string }>('SELECT * FROM consent_withdrawal');
  return new Set(rows.map((row) => row.consent_id));
}

const rowsIn = async (table: string) =>
  (await db.admin.query(`SELECT FROM ${table}`)).rowCount ?? 0;

describe('the record of consents', () => {
  it.each(
    (['rodnapamet_app', 'rodnapamet_system'] as const).flatMap((role) =>
      [
        ...['consent', 'consent_withdrawal'].flatMap((table) => [
          `UPDATE ${table} SET taken_by = taken_by`,
          `TRUNCATE ${table}`,
        ]),
        'DELETE FROM consent_withdrawal',
        ...(role === 'rodnapamet_app' ? ['DELETE FROM consent'] : []),
      ].map((sql) => ({ role, sql })),
    ),
  )('refuses "$sql" to $role', async ({ role, sql }) => {
    await expect(db.as(role, newMember().id, sql)).rejects.toThrow('permission denied');
  });

  it('stays for five years after the consent has ended, and then goes with its slip', async () => {
    const [slipWithBoth, oldSlip] = [await slip(), await slip()];
    const stands = await agree({ slip_id: slipWithBoth });
    const [old, together, recent] = [
      await agree({ slip_id: oldSlip }),
      await agree({ slip_id: slipWithBoth, purpose: 'photo', thing_id: randomUUID() }),
      await agree(),
    ];
    await db.admin.query(
      `INSERT INTO consent_withdrawal (consent_id, withdrawn_at, way)
       VALUES ($1, now() - interval '5 years 2 days', 'code'),
         ($2, now() - interval '5 years 2 days', 'code'),
         ($3, now() - interval '5 years' + interval '2 days', 'account')`,
      [old, together, recent],
    );
    await db.deliveries.tidy();
    const { rows } = await db.admin.query<{ id: string }>('SELECT id FROM consent');
    expect(rows.map(({ id }) => id).toSorted()).toEqual([stands, recent].toSorted());
    expect(await ended()).toEqual(new Set([recent]));
    expect((await db.admin.query('SELECT id FROM consent_slip')).rows).toEqual([
      { id: slipWithBoth },
    ]);
  });

  it('can not be deleted before that, whatever our code asks for', async () => {
    const [stands, over] = [await agree(), await agree()];
    await takeBack(over);
    await db.as('rodnapamet_system', undefined, 'DELETE FROM consent');
    const { rows } = await db.admin.query('SELECT id FROM consent');
    expect(rows).toEqual(expect.arrayContaining([{ id: stands }, { id: over }]));
  });

  it('is not written by members themselves', async () => {
    const { id } = newMember();
    const sql = `INSERT INTO consent (id, member_id, purpose, text_version, language, way, given_at)
      VALUES (gen_random_uuid(), '${id}', 'news', 1, 'bg', 'tap', now())`;
    await expect(db.as('rodnapamet_app', id, sql)).rejects.toThrow('permission denied');
  });

  it.each([
    ['of nobody', { member_id: null }, 'consent_is_of_somebody'],
    ['about no photo in particular', { purpose: 'photo' }, 'consent_is_about_a_thing'],
    ['to news about one thing', { thing_id: randomUUID() }, 'consent_is_about_a_thing'],
    ['to no text', { text_version: 0 }, 'consent_has_a_text'],
    ['that nobody has heard', { way: 'spoken' }, 'consent_is_taken_by_somebody'],
    ['tapped for somebody else', { taken_by: randomUUID() }, 'consent_is_taken_by_somebody'],
  ])('refuses a consent %s', async (_, what, reason) => {
    await expect(agree(what)).rejects.toThrow(reason);
  });

  it('shows a member what was agreed to with their address, and nothing of others', async () => {
    const [ana, boris] = [newMember(), newMember()];
    await db.admin.query(
      `INSERT INTO member (id, email, language)
       VALUES ($1, 'ana@example.org', 'bg'), ($2, 'boris@example.org', 'bg')`,
      [ana.id, boris.id],
    );
    const early = await agree({ slip_id: await slip() });
    const later = await agree({ member_id: ana.id });
    // Said aloud by somebody who left no address.
    await agree({ slip_id: await slip() });
    await reads(early, 'ana@example.org');
    await reads(later);
    const seen = async (viewer: Viewer) =>
      db.withViewer(viewer, async (tx) => ({
        consents: new Set((await tx.consent.findMany({ take: 9 })).map(({ id }) => id)),
        readers: (await tx.newsReader.findMany({ take: 9 })).map(({ consentId }) => consentId),
      }));
    expect(await seen(ana)).toEqual({ consents: new Set([early, later]), readers: [early] });
    expect(await seen(boris)).toEqual({ consents: new Set(), readers: [] });
    expect(await seen(VISITOR)).toEqual({ consents: new Set(), readers: [] });
  });

  it('refuses a consent that somebody has taken from themselves', async () => {
    const { id } = newMember();
    await expect(agree({ member_id: id, taken_by: id, way: 'signed' })).rejects.toThrow(
      'consent_is_not_taken_from_oneself',
    );
  });
});

describe('taking a consent back', () => {
  it('ends every time that the same member has agreed to the same', async () => {
    const { id } = newMember();
    const asked = await agree({ member_id: id });
    const earlier = await agree({ member_id: id });
    await agree({ member_id: id, purpose: 'findable' });
    await agree();
    expect(await takeBack(asked)).toBe(2);
    expect(await ended()).toEqual(new Set([asked, earlier]));
  });

  it('ends the consent to one photo, and not to the others of the same slip', async () => {
    const photo = {
      ...{ slip_id: await slip(), purpose: 'photo' },
      ...{ way: 'signed', taken_by: randomUUID() },
    };
    const first = await agree({ ...photo, thing_id: randomUUID() });
    await agree({ ...photo, thing_id: randomUUID() });
    expect(await takeBack(first)).toBe(1);
    expect(await ended()).toEqual(new Set([first]));
  });

  it.each(['the account', 'the slip'])(
    'ends the news to an address whichever way it was given, when %s says so',
    async (whose) => {
      const { id } = newMember();
      await db.admin.query(
        `INSERT INTO member (id, email, language) VALUES ($1, 'ana@example.org', 'bg')`,
        [id],
      );
      const byAccount = await agree({ member_id: id });
      const bySlip = await agree({ slip_id: await slip() });
      const another = await agree({ slip_id: await slip() });
      await reads(byAccount);
      await reads(bySlip, 'ana@example.org');
      await reads(another, 'boris@example.org');
      expect(await takeBack(whose === 'the account' ? byAccount : bySlip)).toBe(2);
      expect(await ended()).toEqual(new Set([byAccount, bySlip]));
      expect((await db.admin.query('SELECT email FROM news_reader')).rows).toEqual([
        { email: 'boris@example.org' },
      ]);
    },
  );

  it('happens once, and says who of the team has heard it', async () => {
    const consent = await agree();
    const takenBy = randomUUID();
    expect(await takeBack(consent, { way: 'telephone', takenBy })).toBe(1);
    expect(await takeBack(consent, { way: 'account' })).toBe(0);
    expect((await db.admin.query('SELECT * FROM consent_withdrawal')).rows).toEqual([
      { consent_id: consent, withdrawn_at: NOW, way: 'telephone', taken_by: takenBy },
    ]);
  });

  it('does nothing for a consent that does not exist', async () => {
    expect(await takeBack(randomUUID())).toBe(0);
  });
});

describe('whoever has given something for the archive', () => {
  it('is waited for by whoever comes second, and nobody else is', async () => {
    const giver = randomUUID();
    const holds = Promise.withResolvers<undefined>();
    const letsGo = Promise.withResolvers<undefined>();
    const steps: string[] = [];
    const first = db.withSystem('test', async (tx) => {
      await holdGiver(tx, giver);
      holds.resolve(undefined);
      await letsGo.promise;
      steps.push('first');
    });
    await holds.promise;
    const second = db.withViewer(newMember(), async (tx) => {
      await holdGiver(tx, giver);
      steps.push('second');
    });
    await db.withViewer(newMember(), (tx) => holdGiver(tx, randomUUID()));
    await vi.waitFor(async () => {
      const { rowCount } = await db.admin.query(
        `SELECT FROM pg_locks WHERE locktype = 'advisory' AND NOT granted`,
      );
      expect(rowCount).toBeGreaterThan(0);
    });
    expect(steps).toEqual([]);
    letsGo.resolve(undefined);

    await Promise.all([first, second]);
    expect(steps).toEqual(['first', 'second']);
  });
});

describe('a photograph that is no longer there', () => {
  /** A photograph of somebody, and the consent of a person on it who has no account. */
  async function pictured(state = 'draft') {
    const member = newMember();
    await PLANTERS['archive_item']?.(db, member);
    const { rows } = await db.admin.query<{ id: string }>(
      'SELECT id FROM archive_item WHERE member_id = $1',
      [member.id],
    );
    const item = rows[0]?.id ?? '';
    await db.admin.query(`UPDATE archive_item SET state = 'removed' WHERE id = $1 AND $2`, [
      item,
      state === 'removed',
    ]);
    const consent = () =>
      slip().then((slip_id) =>
        agree({ slip_id, taken_by: member.id, purpose: 'photo', thing_id: item, way: 'spoken' }),
      );
    return { member, item, consent };
  }
  const endThose = (most = 100, unused = NOW) =>
    db.withSystem('test', (tx) => endConsentsOfGone(tx, { at: NOW, unused, most }));

  it('ends the consents to it, and no others', async () => {
    const [here, removed] = [await pictured(), await pictured('removed')];
    await here.consent();
    const gone = [
      await removed.consent(),
      await agree({ purpose: 'photo', thing_id: randomUUID() }),
      await agree({ purpose: 'recording', thing_id: randomUUID() }),
      await agree({ purpose: 'named', thing_id: randomUUID() }),
    ];
    await agree();

    expect(await endThose()).toBe(4);

    expect(await ended()).toEqual(new Set(gone));
    expect(await endThose()).toBe(0);
    const { rows } = await db.admin.query('SELECT DISTINCT way FROM consent_withdrawal');
    expect(rows).toEqual([{ way: 'gone' }]);
    expect(
      await db.admin.query(`SELECT FROM outbox WHERE name = 'consent.withdrawn'`),
    ).toHaveProperty('rowCount', 4);
  });

  it('ends the consent to bring photographs once none has come for long', async () => {
    const { member, item } = await pictured();
    const gives = () => agree({ purpose: 'lent', taken_by: member.id, way: 'spoken' });
    const [used, unused] = [await gives(), await gives()];
    const giver = async (id: string | null) =>
      db.admin.query('UPDATE archive_item SET giver = $2 WHERE id = $1', [item, id]);
    await giver(used);
    const later = new Date(NOW.getTime() + 1);

    expect(await endThose()).toBe(0);
    expect(await endThose(100, later)).toBe(1);
    expect(await ended()).toEqual(new Set([unused]));

    await db.admin.query(`UPDATE archive_item SET state = 'removed' WHERE id = $1`, [item]);
    expect(await endThose(100, later)).toBe(1);
  });

  it('ends no more of them at once than asked for', async () => {
    const { consent } = await pictured('removed');
    for (let made = 0; made < 3; made += 1) await consent();
    expect([await endThose(2), await endThose(2)]).toEqual([2, 1]);
  });

  it('shows whoever has asked these people what they have written down, and nobody else', async () => {
    const { member, consent } = await pictured();
    const id = await consent();
    await takeBack(id);
    const seenBy = async (viewer?: string) =>
      Promise.all(
        ['consent', 'consent_withdrawal'].map(
          async (table) => (await db.as('rodnapamet_app', viewer, `SELECT FROM ${table}`)).rowCount,
        ),
      );
    expect(await seenBy(member.id)).toEqual([1, 1]);
    expect(await seenBy(newMember().id)).toEqual([0, 0]);
    expect(await seenBy()).toEqual([0, 0]);
  });
});

describe('R18: what we keep because of a consent goes with it', () => {
  it('has something to prove', () => {
    expect(STORES).not.toEqual([]);
  });

  const cases = STORES.flatMap((store) => [
    { ...store, whose: 'a member', hasAccount: true },
    { ...store, whose: 'somebody without an account', hasAccount: false },
  ]);

  /** One row in the store. Answers the consent on which it stands. */
  async function plant({ table, consent, hasAccount }: (typeof cases)[number]): Promise<string> {
    await PLANTERS[table]?.(db, newMember());
    if (!hasAccount) {
      await db.admin.query('UPDATE consent SET member_id = NULL, slip_id = $1', [await slip()]);
    }
    const { rows } = await db.admin.query<{ id: string }>(`SELECT ${consent} AS id FROM ${table}`);
    expect(rows).toHaveLength(1);
    return rows[0]?.id ?? '';
  }

  it.each(cases)('at once: $table of $whose', async (store) => {
    expect(await takeBack(await plant(store))).toBe(1);
    expect(await rowsIn(store.table)).toBe(0);
  });

  it.each(cases)('within the hour: $table of $whose, if it came later', async (store) => {
    const id = await plant(store);
    await db.deliveries.tidy();
    expect(await rowsIn(store.table)).toBe(1);
    await db.admin.query(`INSERT INTO consent_withdrawal VALUES ($1, now(), 'code')`, [id]);
    await db.deliveries.tidy();
    expect(await rowsIn(store.table)).toBe(0);
  });

  it('and the telephone of a slip after a day', async () => {
    const [old, fresh] = [await slip(), await slip()];
    await agree({ slip_id: old });
    await agree({ slip_id: fresh });
    await db.admin.query(`UPDATE consent_slip SET phone = '+359881234567', created_at = now()`);
    await db.admin.query(
      `UPDATE consent_slip SET created_at = now() - interval '25 hours' WHERE id = $1`,
      [old],
    );
    await db.deliveries.tidy();
    const { rows } = await db.admin.query('SELECT id FROM consent_slip WHERE phone IS NOT NULL');
    expect(rows).toEqual([{ id: fresh }]);
  });
});
