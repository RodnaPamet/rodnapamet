import { randomUUID } from 'node:crypto';
import { ACCEPTED_BEFORE_TRUST, DAYS_TO_RECONSIDER } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { addGiver } from '../../src/consent/index.ts';
import { HOUR } from '../accounts/tools.ts';
import { granny, PHOTO } from '../archive/tools.ts';
import { happened } from '../notifications/happened.ts';
import { reviews, reviewsOfTalks } from './tools.ts';

const DAY = 24 * HOUR;
const CONFLICT = { code: 'conflict' };
const wrong = (part: string) => ({
  code: 'bad_request',
  details: { fields: [`body.${part}`] },
});

describe('an item that has been looked at', () => {
  it('is published once everything has been looked at that needs it', async () => {
    const { waiting, take, publish, stateOf, acts, shelf, iva, database } = await reviews();
    const item = await waiting({ showsLiving: true });
    await expect(publish(iva, item)).rejects.toMatchObject(CONFLICT);
    await take(iva, item);
    await expect(publish(iva, item, [])).rejects.toMatchObject(wrong('checked'));
    await expect(publish(iva, item, ['words', 'pictures'])).rejects.toMatchObject(wrong('checked'));
    expect(await stateOf(item)).toBe('in_review');

    await publish(iva, item, ['words', 'pictures', 'living', 'rights', 'double']);
    expect(await stateOf(item)).toBe('published');
    expect((await shelf.open(item)).decision).toMatchObject({ outcome: 'published', reasons: [] });
    expect((await acts()).map(({ action }) => action)).toEqual(['review_begun', 'item_published']);
    const { rows } = await database.admin.query<{ checks: string; by: string }>(
      'SELECT checks::text, decided_by AS by FROM item_decision WHERE item_id = $1',
      [item],
    );
    expect(rows).toEqual([{ checks: '{words,pictures,living,rights}', by: iva.id }]);
    expect(await happened(database)).toEqual([`item_published ${shelf.ana.id} ${item}`]);
    await expect(publish(iva, item)).rejects.toMatchObject(CONFLICT);
  });

  it('goes back to its contributor with the reasons, and is looked at again', async () => {
    const { waiting, take, sendBack, stateOf, acts, shelf, send, open, iva, ana, clock, database } =
      await reviews();
    const item = await waiting();
    await take(iva, item);
    await expect(sendBack(iva, item, ['other'])).rejects.toMatchObject(wrong('words'));
    const words = 'На гърба пише друга година.';
    await sendBack(iva, item, ['facts_unclear', 'other', 'other'], words);

    const decision = { outcome: 'sent_back', reasons: ['facts_unclear', 'other'], words } as const;
    expect(await stateOf(item)).toBe('draft');
    expect((await shelf.open(item)).decision).toEqual({ ...decision, decidedAt: clock.now() });
    expect((await acts()).at(-1)).toEqual({ action: 'item_sent_back', item, by: iva.id });
    expect(await happened(database)).toEqual([`item_sent_back ${shelf.ana.id} ${item}`]);

    clock.advance(HOUR);
    await shelf.keep(item, PHOTO);
    await send(item);
    await take(ana, item);
    const opened = await open(ana, item);
    expect(opened.reasons).toContain('watched');
    expect(opened.decisions).toMatchObject([decision]);
  });

  it('is decided about only by whoever has taken it', async () => {
    const { waiting, take, publish, sendBack, stateOf, iva, ana, boyan, clock } = await reviews();
    const item = await waiting();
    await take(iva, item);
    for (const decide of [publish, sendBack]) {
      await expect(decide(ana, item)).rejects.toMatchObject(CONFLICT);
      await expect(decide(boyan, item)).rejects.toMatchObject({ code: 'forbidden' });
      await expect(decide(iva, randomUUID())).rejects.toMatchObject({ code: 'not_found' });
    }
    clock.advance(DAY);
    await expect(publish(iva, item)).rejects.toMatchObject(CONFLICT);
    expect(await stateOf(item)).toBe('in_review');
  });

  it('is not published if the person whom it was brought for does not agree any more', async () => {
    const { waiting, take, publish, sendBack, stateOf, member, tools, database, iva } =
      await reviews();
    const giver = randomUUID();
    await addGiver(member, { id: giver, way: 'spoken', textVersion: 1, language: 'bg' }, tools);
    const item = await waiting({ giver });
    await take(iva, item);
    await database.admin.query(
      `INSERT INTO consent_withdrawal (consent_id, withdrawn_at, way) VALUES ($1, now(), 'code')`,
      [giver],
    );
    await expect(publish(iva, item)).rejects.toMatchObject(CONFLICT);
    await sendBack(iva, item);
    expect(await stateOf(item)).toBe('draft');
  });
});

describe('a recording', () => {
  const HEARD = ['words', 'sound', 'consent', 'rights'] as const;

  it('waits until those who speak in it have had their days to think again', async () => {
    const { shelf, send, take, publish, stateOf, iva, clock } = await reviewsOfTalks();
    const { item } = shelf;
    const speaker = granny();
    await shelf.tell({ speakers: [speaker] });
    await shelf.agree(speaker.id);
    await send(item);
    clock.advance(DAYS_TO_RECONSIDER * DAY - 1);
    await take(iva, item);
    await expect(publish(iva, item, HEARD)).rejects.toMatchObject(CONFLICT);
    clock.advance(1);
    await expect(publish(iva, item, ['words', 'sound'])).rejects.toMatchObject(wrong('checked'));
    await publish(iva, item, HEARD);
    expect(await stateOf(item)).toBe('published');
  });

  it('is not published without the consent of each of them', async () => {
    const { shelf, send, take, publish, stateOf, iva, clock, database } = await reviewsOfTalks();
    const { item } = shelf;
    const speaker = granny();
    await shelf.tell({ speakers: [speaker] });
    await shelf.agree(speaker.id);
    await send(item);
    clock.advance(DAYS_TO_RECONSIDER * DAY);
    await take(iva, item);
    await database.admin.query(
      `INSERT INTO consent_withdrawal (consent_id, withdrawn_at, way)
       SELECT id, $1, 'code' FROM consent`,
      [clock.now()],
    );
    await expect(publish(iva, item, HEARD)).rejects.toMatchObject(CONFLICT);
    expect(await stateOf(item)).toBe('in_review');
  });
});

describe('somebody whose things we have often published', () => {
  const grantsOf = `SELECT role::text, granted_by AS by, ended_at IS NULL AS lasts FROM role_grant WHERE member_id = $1`;

  it('brings the next ones without a review, until we end that', async () => {
    const { waiting, take, publish, iva, boyan, database } = await reviews();
    const grants = async () => (await database.admin.query(grantsOf, [boyan.id])).rows as unknown[];
    const one = async () => {
      const item = await waiting();
      await take(iva, item);
      await publish(iva, item);
    };
    for (let n = 1; n < ACCEPTED_BEFORE_TRUST; n += 1) await one();
    expect(await grants()).toEqual([]);
    await one();
    expect(await grants()).toEqual([{ role: 'trusted', by: null, lasts: true }]);

    await database.admin.query(`UPDATE role_grant SET ended_at = granted_at WHERE member_id = $1`, [
      boyan.id,
    ]);
    await one();
    expect(await grants()).toEqual([{ role: 'trusted', by: null, lasts: false }]);
  });
});
