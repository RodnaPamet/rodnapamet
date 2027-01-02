import { randomUUID } from 'node:crypto';
import { RECOGNITIONS_AT_ONCE } from '@rodnapamet/contracts';
import { NOBODY } from '@rodnapamet/db';
import { CONTRIBUTOR_DAYS, MOST_MENTIONS } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { eraseDue, leave } from '../../src/accounts/index.ts';
import { DAY } from '../accounts/tools.ts';
import { BELITSA } from '../archive/tools.ts';
import { makeSteward } from '../stewards/tools.ts';
import { picture, SAID, YES } from './tools.ts';

const FORBIDDEN = { code: 'forbidden' };
const NOT_FOUND = { code: 'not_found' };
const NO = { isConfirmed: false } as const;

/** Somebody whom Gergana recognises, and Boyan says it too. */
async function agreed() {
  const all = await picture();
  const id = await all.recognise();
  await all.answer(id, true);
  return { ...all, id };
}

describe('what our team decides about somebody recognised', () => {
  it('puts the name into the item, where everybody reads it', async () => {
    const { id, toDecide, openIt, decideOn, shown, own, news, record, ...who } = await agreed();
    const item = { id: who.item, kind: 'photo', title: 'Жътва край реката' };
    expect(await toDecide()).toEqual({ recognitions: [{ id, item, isAgreed: true }], next: null });
    expect(await openIt(id)).toEqual({ id, ...SAID, item, isAgreed: true });
    await decideOn(id);
    expect(await shown()).toEqual([
      expect.objectContaining({
        role: 'shown',
        name: SAID.name,
        position: { x: SAID.x, y: SAID.y },
      }),
    ]);
    expect(await own()).toEqual([]);
    expect((await toDecide()).recognitions).toEqual([]);
    expect((await news()).at(-1)).toEqual({
      ...{ member_id: who.gergana.id, kind: 'recognition_accepted', item_id: who.item },
    });
    const entry = { member_id: who.iva.id, subject_id: who.item };
    expect(await record()).toEqual([
      { ...entry, action: 'recognition_opened', reason: null },
      { ...entry, action: 'recognition_confirmed', reason: 'known' },
    ]);
    const { rows } = await who.database.admin.query(
      'SELECT member_id, declared, declared_by, confirmed_by FROM person_mention',
    );
    expect(rows).toEqual([
      {
        ...{ member_id: who.boyan.id, declared: 'deceased' },
        ...{ declared_by: who.boyan.id, confirmed_by: who.iva.id },
      },
    ]);
  });

  it('can be no, and then nothing of it stays', async () => {
    const { id, decideOn, shown, own, news, record, iva, item } = await agreed();
    await decideOn(id, NO);
    expect(await shown()).toEqual([]);
    expect(await own()).toEqual([]);
    expect((await news()).at(-1)).toMatchObject({ kind: 'recognition_declined' });
    expect(await record()).toEqual([
      { member_id: iva.id, subject_id: item, action: 'recognition_declined', reason: null },
    ]);
    await expect(decideOn(id, NO)).rejects.toMatchObject(NOT_FOUND);
  });

  it('waits for whoever has brought the picture, but not for ever', async () => {
    const { recognise, toDecide, openIt, decideOn, clock, shown, database } = await picture();
    const id = await recognise();
    await expect(openIt(id)).rejects.toMatchObject(NOT_FOUND);
    await expect(decideOn(id)).rejects.toMatchObject(NOT_FOUND);
    await database.admin.query('UPDATE recognition SET sent_at = $1', [
      new Date(clock.now().getTime() - CONTRIBUTOR_DAYS * DAY + 1),
    ]);
    expect((await toDecide()).recognitions).toEqual([]);
    clock.advance(1);
    expect((await toDecide()).recognitions).toMatchObject([{ id, isAgreed: false }]);
    await decideOn(id);
    expect(await shown()).toHaveLength(1);
  });

  it('does not wait for somebody who has left us', async () => {
    const { recognise, toDecide, decideOn, database, shown, news, ...who } = await picture();
    const id = await recognise();
    const { boyan, tools, clock } = who;
    await leave(await boyan.now(), { itemsStay: true }, tools);
    clock.advance(14 * DAY);
    await eraseDue(tools);
    const { rows } = await database.admin.query('SELECT member_id FROM archive_item');
    expect(rows).toEqual([{ member_id: NOBODY }]);
    expect((await toDecide()).recognitions).toMatchObject([{ id, isAgreed: false }]);
    await decideOn(id);
    expect(await shown()).toHaveLength(1);
    expect((await news()).map(({ kind }) => kind)).toContain('recognition_accepted');
  });

  it('has no place in the picture if that is not the first one any more', async () => {
    const { id, item, decideOn, database, shown, shelf } = await agreed();
    await database.admin.query(
      'UPDATE archive_file SET position = 2 WHERE item_id = $1 AND position = 1',
      [item],
    );
    await shelf.plantFile(item, 'ready', 1);
    await decideOn(id);
    const { rows } = await database.admin.query('SELECT name, x, y FROM person_mention');
    expect(rows).toEqual([{ name: SAID.name, x: null, y: null }]);
    expect(await shown()).toHaveLength(1);
  });

  it('is about an item that everybody sees', async () => {
    const { id, item, toDecide, openIt, decideOn, shelf } = await agreed();
    await shelf.move(item, 'team', 'hidden');
    expect((await toDecide()).recognitions).toEqual([]);
    await expect(openIt(id)).rejects.toMatchObject(NOT_FOUND);
    await expect(decideOn(id)).rejects.toMatchObject(NOT_FOUND);
  });

  it('adds nobody to an item that names as many as it can', async () => {
    const { id, item, decideOn, database, own } = await agreed();
    await database.admin.query(
      `INSERT INTO person_mention (id, item_id, member_id, role, name, declared, declared_by, died_in)
       SELECT gen_random_uuid(), id, member_id, 'shown', 'Рада Измислена', 'deceased', member_id, 1950
       FROM archive_item, generate_series(1, $2) WHERE id = $1`,
      [item, MOST_MENTIONS],
    );
    await expect(decideOn(id)).rejects.toMatchObject({ code: 'conflict' });
    expect(await own()).toHaveLength(1);
  });

  it('comes page by page', async () => {
    const { toDecide, database } = await agreed();
    await database.admin.query(
      `INSERT INTO recognition (id, file_id, member_id, name, x, y, known_from, sent_at, agreed_at)
       SELECT gen_random_uuid(), file_id, member_id, name, x, y, known_from, sent_at, agreed_at
       FROM recognition, generate_series(1, $1)`,
      [RECOGNITIONS_AT_ONCE],
    );
    const first = await toDecide();
    expect(first.recognitions).toHaveLength(RECOGNITIONS_AT_ONCE);
    expect(await toDecide(undefined, first.next ?? '')).toMatchObject({
      ...{ recognitions: [{}], next: null },
    });
  });
});

describe('who decides about somebody recognised', () => {
  it('is one of us, and not whoever brought the item or looks after its settlement', async () => {
    const { id, toDecide, openIt, decideOn, ana, iva, boyan, staff } = await agreed();
    // One after the other: a refusal that comes while we wait for another one has nobody who takes it.
    await expect(toDecide(boyan)).rejects.toMatchObject(FORBIDDEN);
    await expect(openIt(id, boyan)).rejects.toMatchObject(FORBIDDEN);
    await expect(decideOn(id, YES, boyan)).rejects.toMatchObject(FORBIDDEN);
    await makeSteward(await ana.now(), (await iva.now()).member, BELITSA, staff.tools);
    expect((await toDecide(iva)).recognitions).toEqual([]);
    await expect(openIt(id, iva)).rejects.toMatchObject(FORBIDDEN);
    await decideOn(id, YES, ana);
  });

  it('is nobody who has said it themselves', async () => {
    const { recognise, answer, toDecide, openIt, decideOn, ana, iva } = await picture();
    const id = await recognise({}, iva);
    await answer(id, true);
    expect((await toDecide(iva)).recognitions).toEqual([]);
    await expect(openIt(id, iva)).rejects.toMatchObject(FORBIDDEN);
    await expect(decideOn(id, YES, iva)).rejects.toMatchObject(FORBIDDEN);
    expect((await toDecide(ana)).recognitions).toHaveLength(1);
    await decideOn(id, YES, ana);
  });

  it('hears that there is nobody with this number', async () => {
    const { openIt, decideOn } = await picture();
    await expect(openIt(randomUUID())).rejects.toMatchObject(NOT_FOUND);
    await expect(decideOn(randomUUID())).rejects.toMatchObject(NOT_FOUND);
  });
});
