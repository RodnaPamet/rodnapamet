import { randomUUID } from 'node:crypto';
import type { AgeCorrection } from '@rodnapamet/contracts';
import { describe, expect, it } from 'vitest';
import { correctAge } from '../../src/console/index.ts';
import { team } from './tools.ts';

const FORBIDDEN = { code: 'forbidden' };
const REASON = 'Сбъркал е годината, каза го по телефона';
/** On the clock of the tests it is 1 March 2027. */
const GROWN: AgeCorrection = { bornOn: '1960-05-31', reason: REASON };
const YOUNG: AgeCorrection = { bornOn: '2012-05-31', reason: REASON };

async function ages() {
  const all = await team();
  const { database, tools } = all;
  type Somebody = typeof all.ana;
  return {
    ...all,
    correct: async (who: Somebody, id: string, change = GROWN) =>
      correctAge(await who.now(), id, change, tools),
    growsUpOn: async (id: string) => {
      const { rows } = await database.admin.query<{ on: string | null }>(
        `SELECT to_char(grown_up_on, 'YYYY-MM-DD') AS on FROM profile WHERE member_id = $1`,
        [id],
      );
      return rows[0]?.on;
    },
  };
}

describe('a wrong age', () => {
  it('is corrected in both directions, and the date of birth is not kept', async () => {
    const { correct, growsUpOn, open, iva, boyan } = await ages();
    await correct(iva, boyan.id, YOUNG);
    expect(await growsUpOn(boyan.id)).toBe('2030-05-31');
    expect((await boyan.now()).standing.age).toBe('young');
    expect(await open(iva, boyan.id)).toMatchObject({ age: 'young' });
    await correct(iva, boyan.id);
    expect(await growsUpOn(boyan.id)).toBeNull();
    expect((await boyan.now()).standing.age).toBe('grown');
  });

  it('is written down with who corrected it and why', async () => {
    const { correct, record, iva, boyan } = await ages();
    await correct(iva, boyan.id, YOUNG);
    const { acts } = await record(iva, { to: boyan.id });
    expect(acts[0]).toMatchObject({
      action: 'age_corrected',
      by: { id: iva.id },
      purpose: 'help',
      reason: REASON,
    });
  });

  it('stays as it is if the change cannot be written down', async () => {
    const { correct, growsUpOn, database, iva, boyan } = await ages();
    await database.admin.query(
      `REVOKE INSERT, INSERT (id, member_id, action, purpose, reason, subject_type, subject_id)
       ON audit_log FROM rodnapamet_app`,
    );
    await expect(correct(iva, boyan.id, YOUNG)).rejects.toThrow();
    expect(await growsUpOn(boyan.id)).toBeNull();
  });

  it.each([
    ['of a child who may have no profile', '2015-05-31'],
    ['in the future', '2027-03-02'],
    ['of nobody who lives', '1850-01-01'],
  ])('is not changed to one %s', async (_, bornOn) => {
    const { correct, iva, boyan } = await ages();
    await expect(correct(iva, boyan.id, { bornOn, reason: REASON })).rejects.toMatchObject({
      code: 'bad_request',
      details: { fields: ['body.bornOn'] },
    });
  });

  it('is there only after a member has told us their age', async () => {
    const { correct, join, signedIn, iva } = await ages();
    const { member } = await signedIn(await join('new@example.org'));
    await expect(correct(iva, member.id)).rejects.toMatchObject({ code: 'conflict' });
  });
});

describe('who corrects an age', () => {
  it('is our team, never for themselves, and of whom there is an account', async () => {
    const { correct, ana, iva, boyan } = await ages();
    await expect(correct(boyan, iva.id)).rejects.toMatchObject(FORBIDDEN);
    await expect(correct(ana, ana.id)).rejects.toMatchObject(FORBIDDEN);
    await expect(correct(iva, randomUUID())).rejects.toMatchObject({ code: 'not_found' });
  });

  it('is only an admin for somebody of our team, who would lose their rights by it', async () => {
    const { correct, ana, iva, boyan } = await ages();
    await expect(correct(iva, ana.id, YOUNG)).rejects.toMatchObject(FORBIDDEN);
    await correct(ana, iva.id, YOUNG);
    await expect(correct(iva, boyan.id)).rejects.toMatchObject(FORBIDDEN);
  });
});
