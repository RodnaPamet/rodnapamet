import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { contentOf, takeItemBack } from '../../src/archive/index.ts';
import { archive, DONKA } from './tools.ts';

describe('moving an item', () => {
  it('remembers when it was first published', async () => {
    const { clock, published, move, row } = await archive();
    const id = await published();
    const first = clock.now();
    expect(await row(id)).toMatchObject({ state: 'published', published_at: first });

    clock.advance(60_000);
    await move(id, 'team', 'hidden');
    await move(id, 'team', 'published');

    expect(await row(id)).toMatchObject({ published_at: first, changed_at: clock.now() });
  });

  it('refuses what is not allowed, and changes nothing', async () => {
    const { begin, move, row } = await archive();
    const id = await begin();
    const before = await row(id);

    await expect(move(id, 'server', 'published')).rejects.toMatchObject({ code: 'conflict' });
    await expect(move(randomUUID(), 'server', 'published')).rejects.toMatchObject({
      code: 'not_found',
    });

    expect(await row(id)).toEqual(before);
  });

  it('lets our team remove an item with all that was told of it', async () => {
    const { published, move, row, rest } = await archive();
    const id = await published({ mentions: [DONKA] });

    await move(id, 'team', 'removed');

    expect(await row(id)).toMatchObject({ state: 'removed', title: null });
    expect(await rest()).toEqual({ people: 0, places: 0 });
    await expect(move(id, 'team', 'published')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('happens once, also when the contributor and our program come at the same time', async () => {
    const { ana, tools, database, published, move, row } = await archive();
    const id = await published();
    await move(id, 'team', 'hidden');
    await database.admin.query(`UPDATE archive_item SET state = 'published'`);

    const both = await Promise.allSettled([
      takeItemBack(ana, id, tools),
      move(id, 'server', 'hidden'),
    ]);

    const [first, second] = both.map(({ status }) => status);
    expect([first, second].toSorted()).toEqual(['fulfilled', 'rejected']);
    expect((await row(id))?.['state']).toBe(first === 'fulfilled' ? 'draft' : 'hidden');
  });
});

describe('reading an item', () => {
  it('gives our programs its dates and people', async () => {
    const { ana, database, begin } = await archive();
    const id = await begin({ mentions: [DONKA, { ...DONKA, position: { second: 12 } }] });

    const read = await database.withSystem('A test of the archive', (tx) => contentOf(tx, { id }));

    expect(read).toMatchObject({ when: { earliest: '1903-07-01', latest: '1903-08-13' } });
    expect(read?.mentions.map(({ position }) => position)).toContainEqual({ second: 12 });
    expect(read?.mentions[0]).toMatchObject({ declaredBy: ana.id, confirmedBy: null });
  });
});
