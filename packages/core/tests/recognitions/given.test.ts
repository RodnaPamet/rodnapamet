import { randomUUID } from 'node:crypto';
import { RECOGNITIONS_AT_ONCE } from '@rodnapamet/contracts';
import { MOST_RECOGNISED } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { picture, SAID } from './tools.ts';

const NOT_FOUND = { code: 'not_found' };
const TOO_MANY = { code: 'rate_limited' };

describe('whom a member recognises', () => {
  it('is read by them and by whoever has brought the picture, and by nobody else', async () => {
    const { recognise, own, toAnswer, toDecide, shown, news, boyan, iva, item } = await picture();
    const id = await recognise();
    expect(await own()).toEqual([{ id, ...SAID }]);
    expect(await own(boyan)).toEqual([]);
    expect(await toAnswer()).toEqual({
      recognitions: [
        { id, ...SAID, item: { id: item, kind: 'photo', title: expect.any(String) as unknown } },
      ],
      next: null,
    });
    expect((await toAnswer(iva)).recognitions).toEqual([]);
    expect((await toDecide()).recognitions).toEqual([]);
    expect(await shown()).toEqual([]);
    expect(await news()).toEqual([
      { member_id: boyan.id, kind: 'person_recognised', item_id: item },
    ]);
  });

  it('is kept once, however often the same words come', async () => {
    const { recognise, own, news, iva } = await picture();
    const id = await recognise();
    await recognise({ id });
    expect(await own()).toHaveLength(1);
    expect(await news()).toHaveLength(1);
    await expect(recognise({ id, name: 'Друга Измислена' })).rejects.toMatchObject({
      code: 'conflict',
    });
    await expect(recognise({ id }, iva)).rejects.toMatchObject({ code: 'conflict' });
  });

  it('may have no years, but none that cannot be right', async () => {
    const { recognise, own } = await picture();
    await recognise({ bornIn: null, diedIn: null });
    expect(await own()).toMatchObject([{ bornIn: null, diedIn: null }]);
    await expect(recognise({ bornIn: 1950, diedIn: 1940 })).rejects.toMatchObject({
      ...{ code: 'bad_request', details: { fields: ['body.diedIn'] } },
    });
  });

  it('is somebody in a picture that everybody sees', async () => {
    const { recognise, own, shelf, waiting, show, item } = await picture();
    await expect(recognise({}, undefined, randomUUID())).rejects.toMatchObject(NOT_FOUND);
    await expect(recognise({}, undefined, await waiting())).rejects.toMatchObject(NOT_FOUND);
    const paper = await show({ kind: 'document', language: 'bg' });
    await expect(recognise({}, undefined, paper)).rejects.toMatchObject(NOT_FOUND);
    await shelf.move(item, 'team', 'hidden');
    await expect(recognise()).rejects.toMatchObject(NOT_FOUND);
    await expect(own()).rejects.toMatchObject(NOT_FOUND);
  });

  it('waits for our team at once in a picture of their own', async () => {
    const { recognise, toAnswer, toDecide, news, boyan } = await picture();
    const id = await recognise({}, boyan);
    expect((await toAnswer()).recognitions).toEqual([]);
    expect((await toDecide()).recognitions).toMatchObject([{ id, isAgreed: true }]);
    expect(await news()).toEqual([]);
  });

  it('can be taken back by nobody but them', async () => {
    const { recognise, takeBack, own, toAnswer, boyan, show } = await picture();
    const id = await recognise();
    await expect(takeBack(id, boyan)).rejects.toMatchObject(NOT_FOUND);
    await expect(takeBack(id, undefined, await show())).rejects.toMatchObject(NOT_FOUND);
    await takeBack(id);
    await expect(takeBack(id)).rejects.toMatchObject(NOT_FOUND);
    expect(await own()).toEqual([]);
    expect((await toAnswer()).recognitions).toEqual([]);
  });

  it('is a few people in one item, and not many that wait altogether', async () => {
    const { recognise, show, database, gergana } = await picture();
    for (let each = 0; each < MOST_RECOGNISED.inItem; each += 1) await recognise();
    await expect(recognise()).rejects.toMatchObject(TOO_MANY);
    const other = await show();
    await recognise({}, undefined, other);
    await database.admin.query(
      `INSERT INTO recognition (id, file_id, member_id, name, x, y, known_from, sent_at)
       SELECT gen_random_uuid(), file_id, member_id, name, x, y, known_from, sent_at
       FROM (SELECT * FROM recognition WHERE member_id = $1 LIMIT 1) one, generate_series(1, $2)`,
      [gergana.id, MOST_RECOGNISED.altogether - MOST_RECOGNISED.inItem - 1],
    );
    await expect(recognise({}, undefined, await show())).rejects.toMatchObject(TOO_MANY);
  });
});

describe('the word of whoever has brought the picture', () => {
  it('sends on to our team what is right', async () => {
    const { recognise, answer, toAnswer, toDecide, shown, own, news } = await picture();
    const id = await recognise();
    await answer(id, true);
    expect((await toAnswer()).recognitions).toEqual([]);
    expect((await toDecide()).recognitions).toMatchObject([{ id, isAgreed: true }]);
    expect(await own()).toHaveLength(1);
    expect(await shown()).toEqual([]);
    expect(await news()).toHaveLength(1);
    await expect(answer(id, false)).rejects.toMatchObject(NOT_FOUND);
  });

  it('ends what is not right, and whoever said it hears that', async () => {
    const { recognise, answer, own, toAnswer, news, gergana, item } = await picture();
    await answer(await recognise(), false);
    expect(await own()).toEqual([]);
    expect((await toAnswer()).recognitions).toEqual([]);
    expect((await news()).at(-1)).toEqual({
      ...{ member_id: gergana.id, kind: 'recognition_declined', item_id: item },
    });
  });

  it('is asked of nobody else', async () => {
    const { recognise, answer, gergana, iva, own } = await picture();
    const id = await recognise();
    for (const who of [gergana, iva]) {
      await expect(answer(id, true, who)).rejects.toMatchObject(NOT_FOUND);
    }
    expect(await own()).toHaveLength(1);
  });

  it('comes page by page', async () => {
    const { toAnswer, database, member, gergana, show } = await picture();
    await show();
    await database.admin.query(
      `INSERT INTO recognition (id, file_id, member_id, name, x, y, known_from, sent_at)
       SELECT gen_random_uuid(), (SELECT id FROM archive_file WHERE member_id = $1 LIMIT 1), $2,
         'Рада Измислена', 1, 1, 'told', now() FROM generate_series(1, $3)`,
      [member.id, gergana.id, RECOGNITIONS_AT_ONCE + 1],
    );
    const first = await toAnswer();
    expect(first.recognitions).toHaveLength(RECOGNITIONS_AT_ONCE);
    const rest = await toAnswer(undefined, first.next ?? '');
    expect(rest).toMatchObject({ recognitions: [{}], next: null });
  });
});
