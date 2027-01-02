import { randomUUID } from 'node:crypto';
import type { ConsentsWish } from '@rodnapamet/contracts';
import { describe, expect, it } from 'vitest';
import { answerProof } from '../../src/accounts/letters.ts';
import {
  agree,
  consentsOf,
  consentsOfCaller,
  joinNews,
  openSlip,
  takeBackByTelephone,
  wishForNews,
} from '../../src/consent/index.ts';
import { recordConsents } from '../../src/testing/index.ts';
import { NUMBER } from '../accounts/tools.ts';
import { BOYAN, team } from '../console/tools.ts';

const FORBIDDEN = { code: 'forbidden' };
const NEWS = { purpose: 'news', textVersion: 1, language: 'bg' } as const;
const READER = 'reader@example.org';
const REASON = 'Обади се днес и иска да си оттегли съгласието';

/** Our team, and the people who call it. */
async function callers() {
  const all = await team();
  const { tools, post, database } = all;
  type Somebody = typeof all.ana;
  const { member: boyan } = await all.boyan.now();

  /** A visitor whose voice has been recorded, with the slip in their hand. */
  const hasSpoken = async (thingId = randomUUID()) => {
    const id = randomUUID();
    const consents = [{ id, purpose: 'recording', thingId, textVersion: 1 }] as const;
    const heard = { slipId: randomUUID(), language: 'bg', way: 'spoken', phone: null } as const;
    const code = await recordConsents(boyan, { ...heard, consents }, tools);
    return { id, code };
  };
  /** Somebody without an account who reads our news. */
  const reads = async (email = READER) => {
    const id = randomUUID();
    await wishForNews({ id, email, language: 'bg' }, tools);
    await answerProof(id, tools);
    const text = post.letters.findLast((each) => each.id === `${id}.letter`)?.text ?? '';
    const token = /potvardi-novini#(?<token>[\w-]+)/u.exec(text)?.groups?.['token'] ?? '';
    await joinNews({ token, textVersion: 1, language: 'bg' }, tools);
  };
  const boyanAgrees = async () => {
    const id = randomUUID();
    await agree(boyan, { id, ...NEWS }, tools);
    return id;
  };
  return {
    ...all,
    hasSpoken,
    reads,
    boyanAgrees,
    boyansConsents: () => consentsOf(boyan, tools),
    /** The consents that somebody of our team finds, and what stands in the record after that. */
    search: async (who: Somebody, wish: Wish, reason = REASON) =>
      consentsOfCaller(await who.now(), { ...wish, reason }, tools),
    takeBack: async (who: Somebody, id: string) => takeBackByTelephone(await who.now(), id, tools),
    written: async () => {
      const { acts } = await all.record(all.ana);
      return acts
        .filter(({ action }) => action.startsWith('consent'))
        .map(({ action, by, to, purpose, reason }) => ({
          action,
          by: by?.id,
          to,
          purpose,
          reason,
        }));
    },
    silence: () =>
      database.admin.query(
        `REVOKE INSERT, INSERT (id, member_id, action, purpose, reason, subject_type, subject_id)
         ON audit_log FROM rodnapamet_app`,
      ),
  };
}

type Wish = ConsentsWish extends infer Each
  ? Each extends ConsentsWish
    ? Omit<Each, 'reason'>
    : never
  : never;

describe('what a caller has agreed to', () => {
  it('is found by the code on their slip, and names nobody', async () => {
    const { search, hasSpoken, boyanAgrees, iva, written } = await callers();
    const { id, code } = await hasSpoken();
    await hasSpoken();
    await boyanAgrees();
    const found = await search(iva, { by: 'code', code });
    expect(found).toMatchObject([{ id, purpose: 'recording', way: 'spoken' }]);
    expect(await written()).toEqual([
      { action: 'consents_opened', by: iva.id, to: null, purpose: 'request', reason: REASON },
    ]);
  });

  it('is found by the address, the number and the number of an account', async () => {
    const { search, boyanAgrees, iva, boyan, written, database } = await callers();
    await database.admin.query('UPDATE member SET phone = $1 WHERE id = $2', [NUMBER, boyan.id]);
    const id = await boyanAgrees();
    const ways: Wish[] = [
      { by: 'email', email: BOYAN },
      { by: 'phone', phone: NUMBER },
      { by: 'id', id: boyan.id },
    ];
    for (const way of ways) {
      expect(await search(iva, way)).toMatchObject([{ id, purpose: 'news', way: 'tap' }]);
    }
    expect((await written()).map(({ to }) => to)).toEqual([boyan.id, boyan.id, boyan.id]);
  });

  it('is found by the address of somebody who has no account', async () => {
    const { search, reads, iva, written } = await callers();
    await reads();
    await reads('another@example.org');
    expect(await search(iva, { by: 'email', email: READER })).toMatchObject([{ purpose: 'news' }]);
    expect(await written()).toMatchObject([{ action: 'consents_opened', to: null }]);
  });

  it('is found by the photograph or recording, with everybody else who has agreed to it', async () => {
    const { search, hasSpoken, takeBack, iva, written, record, ana } = await callers();
    const item = randomUUID();
    const first = await hasSpoken(item);
    const second = await hasSpoken(item);
    await hasSpoken();

    const ids = async () => (await search(iva, { by: 'item', item })).map(({ id }) => id).sort();

    expect(await ids()).toEqual([first.id, second.id].sort());
    expect(await written()).toMatchObject([{ action: 'consents_opened', by: iva.id, to: null }]);
    expect((await record(ana)).acts).toContainEqual(
      expect.objectContaining({ action: 'consents_opened', item: { id: item, title: null } }),
    );
    await takeBack(iva, first.id);
    expect(await ids()).toEqual([second.id]);
  });

  it('is an empty list for everybody else, and the question is written down all the same', async () => {
    const { search, iva, boyan, written } = await callers();
    const code = '0000 0000 0000';
    expect(await search(iva, { by: 'code', code })).toEqual([]);
    expect(await search(iva, { by: 'email', email: READER })).toEqual([]);
    expect(await search(iva, { by: 'phone', phone: NUMBER })).toEqual([]);
    expect(await search(iva, { by: 'id', id: boyan.id })).toEqual([]);
    expect((await written()).map(({ to }) => to)).toEqual([boyan.id, null, null, null]);
  });

  it('is shown only to our team, and only if that can be written down', async () => {
    const { search, boyanAgrees, silence, iva, boyan } = await callers();
    await boyanAgrees();
    const wish = { by: 'id', id: boyan.id } as const;
    await expect(search(boyan, wish)).rejects.toMatchObject(FORBIDDEN);
    await expect(search(iva, wish, 'помощ     ')).rejects.toThrow();
    await silence();
    await expect(search(iva, wish)).rejects.toThrow();
  });
});

describe('a consent taken back by telephone', () => {
  it('is over for whoever holds the slip, and nobody is named for it', async () => {
    const { takeBack, hasSpoken, tools, iva, written, database } = await callers();
    const { id, code } = await hasSpoken();
    await takeBack(iva, id);
    expect((await openSlip(code, tools)).consents).toEqual([]);
    const { rows } = await database.admin.query(
      'SELECT way, taken_by AS by FROM consent_withdrawal',
    );
    expect(rows).toEqual([{ way: 'telephone', by: iva.id }]);
    expect(await written()).toEqual([
      { action: 'consent_taken_back', by: iva.id, to: null, purpose: null, reason: null },
    ]);
  });

  it('is over for a member, and is written down once', async () => {
    const { takeBack, boyanAgrees, boyansConsents, iva, boyan, written } = await callers();
    const id = await boyanAgrees();
    expect(await boyansConsents()).toHaveLength(1);
    await Promise.all([takeBack(iva, id), takeBack(iva, id)]);
    await takeBack(iva, id);
    expect(await boyansConsents()).toEqual([]);
    expect(await written()).toMatchObject([{ action: 'consent_taken_back', to: boyan.id }]);
  });

  it('is up to our team, and has to be there', async () => {
    const { takeBack, boyanAgrees, iva, boyan } = await callers();
    const id = await boyanAgrees();
    await expect(takeBack(boyan, id)).rejects.toMatchObject(FORBIDDEN);
    await expect(takeBack(iva, randomUUID())).rejects.toMatchObject({ code: 'not_found' });
  });

  it('stays as it was if it cannot be written down', async () => {
    const { takeBack, boyanAgrees, boyansConsents, silence, iva } = await callers();
    const id = await boyanAgrees();
    await silence();
    await expect(takeBack(iva, id)).rejects.toThrow();
    expect(await boyansConsents()).toMatchObject([{ id }]);
  });
});
