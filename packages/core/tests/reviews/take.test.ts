import { randomUUID } from 'node:crypto';
import { HOURS_TO_REVIEW } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { HOUR } from '../accounts/tools.ts';
import { PHOTO } from '../archive/tools.ts';
import { reviews } from './tools.ts';

const CONFLICT = { code: 'conflict' };

describe('an item that waits for a review', () => {
  it('belongs for a day to whoever of us has taken it', async () => {
    const { waiting, take, acts, iva, ana, clock } = await reviews();
    const item = await waiting();
    const until = new Date(clock.now().getTime() + HOURS_TO_REVIEW * HOUR);
    expect(await take(iva, item)).toEqual(until);
    await expect(take(ana, item)).rejects.toMatchObject(CONFLICT);

    clock.advance(HOUR);
    expect(await take(iva, item)).toEqual(new Date(until.getTime() + HOUR));
    clock.advance(HOURS_TO_REVIEW * HOUR);
    expect(await take(ana, item)).toEqual(expect.any(Date));
    await expect(take(iva, item)).rejects.toMatchObject(CONFLICT);
    expect(await acts()).toEqual(
      [iva, iva, ana].map(({ id: by }) => ({ action: 'review_begun', item, by })),
    );
  });

  it('can be left to somebody else', async () => {
    const { waiting, take, giveBack, iva, ana, boyan } = await reviews();
    const item = await waiting();
    await take(iva, item);
    await giveBack(ana, item);
    await expect(giveBack(boyan, item)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(take(ana, item)).rejects.toMatchObject(CONFLICT);
    await giveBack(iva, item);
    await giveBack(iva, item);
    expect(await take(ana, item)).toEqual(expect.any(Date));
  });

  it('is another one if it has been sent again', async () => {
    const { waiting, take, send, shelf, open, iva, ana, clock } = await reviews();
    const item = await waiting();
    await take(iva, item);
    clock.advance(HOUR);
    await shelf.move(item, 'team', 'draft');
    await expect(open(iva, item)).rejects.toMatchObject(CONFLICT);
    await shelf.keep(item, PHOTO);
    await send(item);
    await expect(open(iva, item)).rejects.toMatchObject(CONFLICT);
    expect(await take(ana, item)).toEqual(expect.any(Date));
  });

  it('is taken by one of two who want it at the same moment', async () => {
    const { waiting, take, acts, iva, ana } = await reviews();
    const item = await waiting();
    const both = await Promise.allSettled([take(iva, item), take(ana, item)]);
    expect(both.map(({ status }) => status).toSorted()).toEqual(['fulfilled', 'rejected']);
    expect(await acts()).toHaveLength(1);
  });

  it('is taken only while it waits, and only by those who may review it', async () => {
    const { waiting, shelf, take, acts, iva, boyan } = await reviews();
    const [item, draft, gone] = [await waiting(), await shelf.begin(), await waiting()];
    await shelf.move(gone, 'team', 'removed');
    await expect(take(iva, draft)).rejects.toMatchObject(CONFLICT);
    await expect(take(iva, gone)).rejects.toMatchObject({ code: 'not_found' });
    await expect(take(iva, randomUUID())).rejects.toMatchObject({ code: 'not_found' });
    for (const id of [item, draft, gone, randomUUID()])
      await expect(take(boyan, id)).rejects.toMatchObject({ code: 'forbidden' });
    expect(await acts()).toEqual([]);
  });
});
