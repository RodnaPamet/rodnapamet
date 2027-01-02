import { randomUUID } from 'node:crypto';
import { takeBackConsent, type TakenBack } from '@rodnapamet/db';
import { describe, expect, it } from 'vitest';
import { eraseDue, leave } from '../src/accounts/index.ts';
import { agree } from '../src/consent/index.ts';
import { forgetAgain, noteErased, noteWithdrawn } from '../src/gone.ts';
import { memoryFiles } from '../src/testing/index.ts';
import { accounts, count, DAY, EMAIL, HOUR } from './accounts/tools.ts';

/** Ana, who reads our news, and the lists beside our files. */
async function ana() {
  const all = await accounts();
  const { database, clock, join, signedIn } = all;
  const tools = { ...all.tools, files: memoryFiles() };
  const signed = await signedIn(await join());
  const memberId = signed.member.id;
  const profile = "INSERT INTO profile (member_id, name) VALUES ($1, 'Ана')";
  await database.admin.query(profile, [memberId]);
  const consentId = randomUUID();
  const news = { id: consentId, purpose: 'news', textVersion: 1, language: 'bg' } as const;
  await agree(signed.member, news, tools);

  return {
    ...all,
    tools,
    memberId,
    consentId,
    /** Everything that the worker does for whoever goes. */
    goes: async () => {
      await leave(signed, { itemsStay: false }, tools);
      clock.advance(14 * DAY);
      await eraseDue(tools);
      await noteErased(memberId, {}, tools);
      await noteWithdrawn(consentId, tools);
    },
    endsConsent: async (how: DistributiveOmit<TakenBack, 'consentId'>) => {
      await database.withSystem('Test', (tx) => takeBackConsent(tx, { consentId, ...how }));
      await noteWithdrawn(consentId, tools);
    },
    /** The database is again as it was before Ana went, or before she took her consent back. */
    restore: async () => {
      const { admin } = database;
      await admin.query(
        `INSERT INTO member (id, email, language, created_at, phone_proved_at)
         VALUES ($1, $2, 'bg', $3, $3) ON CONFLICT DO NOTHING`,
        [memberId, EMAIL, clock.now()],
      );
      await admin.query(`${profile} ON CONFLICT DO NOTHING`, [memberId]);
      await admin.query('DELETE FROM consent_withdrawal');
      await admin.query('INSERT INTO news_reader (consent_id, email) VALUES ($1, $2)', [
        consentId,
        EMAIL,
      ]);
    },
    howItEnded: async () => {
      const { rows } = await database.admin.query(
        'SELECT withdrawn_at AS at, way::text, taken_by FROM consent_withdrawal',
      );
      return rows as unknown[];
    },
  };
}
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

describe('after an older copy of the database has come back', () => {
  it('whoever has left us goes again, with everything', async () => {
    const { goes, restore, tools, database, clock, howItEnded } = await ana();
    await goes();
    const at = clock.now();
    clock.advance(DAY);
    await restore();
    expect(await count(database, 'member')).toBe(1);

    expect(await forgetAgain(tools)).toEqual({ items: 0, consents: 1, members: 1 });

    expect(await count(database, 'member')).toBe(0);
    expect(await count(database, 'profile')).toBe(0);
    expect(await count(database, 'news_reader')).toBe(0);
    expect(await howItEnded()).toEqual([{ at, way: 'leaving', taken_by: null }]);
    expect(await forgetAgain(tools)).toEqual({ items: 0, consents: 0, members: 0 });
  });

  it.each([
    { way: 'telephone', takenBy: randomUUID() },
    { way: 'gone', takenBy: undefined },
  ] as const)('a consent ends again as it had ended ($way), and its member stays', async (how) => {
    const { endsConsent, restore, tools, database, clock, howItEnded } = await ana();
    const at = clock.now();
    await endsConsent(how.way === 'gone' ? { at, way: how.way } : { at, ...how });
    clock.advance(HOUR);
    await restore();

    expect(await forgetAgain(tools)).toEqual({ items: 0, consents: 1, members: 0 });

    expect(await howItEnded()).toEqual([{ at, way: how.way, taken_by: how.takenBy ?? null }]);
    expect(await count(database, 'news_reader')).toBe(0);
    expect(await count(database, 'member')).toBe(1);
  });

  it('nothing happens to anybody else, however long the lists are', async () => {
    const { tools, memberId, database } = await ana();
    for (let entry = 0; entry < 501; entry += 1) await noteErased(randomUUID(), {}, tools);
    expect(await forgetAgain(tools)).toEqual({ items: 0, consents: 0, members: 0 });
    await noteErased(memberId, {}, tools);
    expect(await forgetAgain(tools)).toEqual({ items: 0, consents: 0, members: 1 });
    expect(await count(database, 'member')).toBe(0);
  });
});

describe('the lists', () => {
  it('hold when somebody went, but nothing that tells who it was', async () => {
    const { tools, clock } = await ana();
    const id = randomUUID();
    const at = clock.now().toISOString();
    await noteErased(id, {}, tools);
    const file = await tools.files.read(`gone/members/${id}`);
    expect(file?.type).toBe('application/json');
    expect(JSON.parse(new TextDecoder().decode(file?.bytes))).toEqual({ at });
  });

  it('keep the first entry when the news of it comes twice', async () => {
    const { tools, clock } = await ana();
    const id = randomUUID();
    await noteErased(id, {}, tools);
    const first = await tools.files.read(`gone/members/${id}`);
    clock.advance(DAY);
    await noteErased(id, {}, tools);
    expect(await tools.files.read(`gone/members/${id}`)).toEqual(first);
  });

  it('do not hide that an entry could not be written', async () => {
    const { tools } = await ana();
    const files = { ...tools.files, put: () => Promise.reject(new Error('Out of order')) };
    await expect(noteErased(randomUUID(), {}, { ...tools, files })).rejects.toThrow('Out of order');
  });

  it('have no entry for a consent of which nothing is known any more', async () => {
    const { tools } = await ana();
    const id = randomUUID();
    await noteWithdrawn(id, tools);
    expect(await tools.files.read(`gone/consents/${id}`)).toBeUndefined();
  });
});
