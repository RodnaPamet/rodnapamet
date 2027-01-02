import { randomUUID } from 'node:crypto';
import { PLANTERS } from '@rodnapamet/db/testing/planters';
import type { ItemKind } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  checkFile,
  leaveOut,
  keyOf,
  openOwnItem,
  removeFile,
  sendItem,
  settleItem,
  takeItemBack,
  tidyArchive,
  type CheckTools,
} from '../../src/archive/index.ts';
import { TEST_FILE } from '../../src/scanner.ts';
import { madeUpPhoto } from '../../src/testing/index.ts';
import { happened } from '../notifications/happened.ts';
import { DONKA, fileArchive, PHOTO } from './tools.ts';

const { signal } = new AbortController();
/** A photograph on whose rights the contributor's word is enough. */
const OWN = { rights: 'own_work' } as const;
/** Somebody of whom the contributor says that they are alive. */
const LIVING = { declared: 'living', bornIn: 1960, diedIn: null } as const;
const HARMFUL = Buffer.concat([madeUpPhoto('harmful'), TEST_FILE]);

/** The archive, and a member of whose photographs nobody has to look at the harmless ones. */
async function world({ isTrusted = false } = {}) {
  const all = await fileArchive();
  const { ana, database } = all;
  await PLANTERS['profile']?.(database, ana);
  if (isTrusted)
    await database.admin.query(
      `INSERT INTO role_grant (id, member_id, role, granted_at)
       VALUES (gen_random_uuid(), $1, 'trusted', '2027-01-01')`,
      [ana.id],
    );
  /** An item whose files have arrived, and that has been sent. */
  const sent = async (contents: readonly Uint8Array[], kind: ItemKind = 'photo') => {
    const item = await all.draft(kind);
    await all.keep(item, { ...OWN, kind });
    const files: string[] = [];
    for (const bytes of contents) files.push(await all.bring(item, bytes));
    await sendItem(ana, item, all.tools);
    return { item, files };
  };
  const tools = { ...all.tools, signal };
  const check = (id: string) => checkFile(id, tools);
  const settle = (id: string) => settleItem(id, tools);
  const stateOf = async (id: string) => (await all.row(id))?.['state'];
  return { ...all, tools, sent, check, settle, stateOf };
}

describe('an item that has been sent', () => {
  it('waits until all of its files have been looked at', async () => {
    const { ana, database, sent, check, settle, stateOf } = await world({ isTrusted: true });
    const { item, files } = await sent([madeUpPhoto('front'), madeUpPhoto('back')]);

    await settle(item);
    expect(await stateOf(item)).toBe('processing');
    await check(files[0] ?? '');
    await settle(item);
    expect(await stateOf(item)).toBe('processing');
    await check(files[1] ?? '');
    await settle(item);
    await settle(item);
    expect(await stateOf(item)).toBe('published');
    expect(await happened(database)).toEqual([`item_published ${ana.id} ${item}`]);
  });

  it('is looked at by a person if the contributor is new', async () => {
    const { database, sent, check, settle, stateOf, row } = await world();
    const { item, files } = await sent([madeUpPhoto()]);
    await check(files[0] ?? '');

    await settle(item);

    expect(await stateOf(item)).toBe('in_review');
    expect(await row(item)).toMatchObject({ published_at: null });
    expect(await happened(database)).toEqual([]);
  });

  it('is looked at by a person if it needs it, however trusted the contributor is', async () => {
    const { ana, keep, draft, bring, tools, check, settle, stateOf } = await world({
      isTrusted: true,
    });
    const item = await draft();
    const file = await bring(item, madeUpPhoto());
    await check(file);
    const hidden = [{ file, places: [{ x: 500, y: 300, radius: 40 }] }];
    await keep(item, { ...OWN, showsLiving: true, hidden });
    await sendItem(ana, item, tools);
    await leaveOut(file, tools);

    await settle(item);

    expect(await stateOf(item)).toBe('in_review');
  });

  it.each([
    ['somebody living is to be seen on it', { showsLiving: true }],
    ['somebody is named who may be alive', { mentions: [{ ...DONKA, ...LIVING }] }],
  ])(
    'is looked at by a person if %s, also where we had let it through before',
    async (_, changes) => {
      const { ana, keep, sent, tools, check, settle, stateOf } = await world({ isTrusted: true });
      const { item, files } = await sent([madeUpPhoto()]);
      await check(files[0] ?? '');
      await settle(item);
      expect(await stateOf(item)).toBe('published');

      await expect(keep(item, { ...OWN, ...changes })).rejects.toMatchObject({ code: 'conflict' });
      await takeItemBack(ana, item, tools);
      const [file = ''] = files;
      const hidden = [{ file, places: [{ x: 500, y: 300, radius: 40 }] }];
      await keep(item, { ...OWN, ...changes, hidden });
      await sendItem(ana, item, tools);
      await leaveOut(file, tools);
      await settle(item);

      expect(await stateOf(item)).toBe('in_review');
    },
  );

  it('is looked at by a person if everybody can see the same file in another item', async () => {
    const { sent, check, settle, stateOf, published, database } = await world({ isTrusted: true });
    const { item, files } = await sent([madeUpPhoto()]);
    await check(files[0] ?? '');
    const other = await published();
    await database.admin.query(
      `UPDATE archive_file SET state = 'ready', checked_at = now(),
         fingerprint = (SELECT fingerprint FROM archive_file WHERE item_id = $1)
       WHERE item_id = $2`,
      [item, other],
    );

    await settle(item);

    expect(await stateOf(item)).toBe('in_review');
  });

  it('goes back to the contributor with the reason if one of its files is refused', async () => {
    const { ana, database, sent, check, settle, stateOf, fileRow } = await world({
      isTrusted: true,
    });
    const { item, files } = await sent([madeUpPhoto('front'), HARMFUL]);
    await check(files[1] ?? '');

    await settle(item);

    expect(await stateOf(item)).toBe('draft');
    expect(await happened(database)).toEqual([`item_unreadable ${ana.id} ${item}`]);
    expect(await fileRow(files[0] ?? '')).toMatchObject({ state: 'arrived' });
    expect(await fileRow(files[1] ?? '')).toMatchObject({ state: 'refused', fault: 'harmful' });
  });

  it('can be sent again with another file in place of the refused one', async () => {
    const { ana, sent, check, settle, stateOf, bring, tools } = await world({ isTrusted: true });
    const { item, files } = await sent([HARMFUL]);
    await check(files[0] ?? '');
    await settle(item);
    await check(await bring(item, madeUpPhoto()));
    // Otherwise a book could lose a page without anybody noticing.
    await expect(sendItem(ana, item, tools)).rejects.toMatchObject({ code: 'bad_request' });

    await removeFile(ana, files[0] ?? '', tools);
    await sendItem(ana, item, tools);
    await settle(item);

    expect(await stateOf(item)).toBe('published');
  });

  it('is left alone where it is not ours any more, and where there is none', async () => {
    const { ana, sent, check, settle, tools, row } = await world({ isTrusted: true });
    const { item, files } = await sent([madeUpPhoto()]);
    await check(files[0] ?? '');
    await takeItemBack(ana, item, tools);
    const before = await row(item);

    await settle(item);
    await settle(randomUUID());

    expect(await row(item)).toEqual(before);
  });

  it('is decided about by the same rules when two of us decide at once', async () => {
    const { sent, check, settle, stateOf } = await world({ isTrusted: true });
    const { item, files } = await sent([madeUpPhoto()]);
    await check(files[0] ?? '');

    await Promise.all([settle(item), settle(item), settle(item)]);

    expect(await stateOf(item)).toBe('published');
  });
});

class Death extends Error {}

/** The same tools, for a program that dies before or after one of the calls that it makes. */
function mortal(tools: CheckTools, deadly: { readonly call: number; readonly isAfter: boolean }) {
  let calls = 0;
  const until = async <Answer>(ask: () => Promise<Answer>): Promise<Answer> => {
    calls += 1;
    const isDeadly = calls === deadly.call;
    if (isDeadly && !deadly.isAfter) throw new Death();
    const answer = await ask();
    if (isDeadly) throw new Death();
    return answer;
  };
  const { database, quarantine, scanner, converters, files } = tools;
  const withSystem: CheckTools['database']['withSystem'] = (...args) =>
    until(() => database.withSystem(...args));
  return {
    ...tools,
    database: { withSystem },
    quarantine: {
      ...quarantine,
      read: (key: string) => until(() => quarantine.read(key)),
      remove: (key: string) => until(() => quarantine.remove(key)),
    },
    scanner: {
      ...scanner,
      isHarmful: (...args: Parameters<typeof scanner.isHarmful>) =>
        until(() => scanner.isHarmful(...args)),
    },
    converters: {
      ...converters,
      convert: (task: Parameters<typeof converters.convert>[0]) =>
        until(() => converters.convert(task)),
    },
    files: {
      ...files,
      put: (...args: Parameters<typeof files.put>) => until(() => files.put(...args)),
    },
  };
}

describe('killing the worker loses nothing', () => {
  /** Hands out what has happened, as the worker does: what was not finished comes again. */
  const handOut = async ({ database }: Awaited<ReturnType<typeof world>>, tools: CheckTools) => {
    for (;;) {
      const { rows } = await database.admin.query<{ position: string; name: string; id: string }>(
        `SELECT position, name, aggregate_id AS id FROM outbox
         WHERE name LIKE 'archive%' AND delivered_at IS NULL ORDER BY position LIMIT 1`,
      );
      const [event] = rows;
      if (!event) return;
      await (event.name === 'archive_file.arrived' ? checkFile : settleItem)(event.id, tools);
      await database.admin.query('UPDATE outbox SET delivered_at = now() WHERE position = $1', [
        event.position,
      ]);
    }
  };

  it.each([
    ['good files', 'published', [null, null]],
    ['a harmful file', 'draft', [null, 'harmful']],
  ])('at any call that it makes about an item with %s', async (_, state, faults) => {
    const all = await world({ isTrusted: true });
    const { sent, tools, stateOf, fileRow, stored, kept, clock } = all;
    let deaths = 0;
    let isAlive = false;
    for (let call = 1; !isAlive; call += 1)
      for (const isAfter of [false, true]) {
        const name = `${String(call)} ${String(isAfter)}`;
        const { item, files } = await sent(
          faults.map((fault, side) =>
            Buffer.concat([
              madeUpPhoto(`${name} ${String(side)}`),
              fault ? TEST_FILE : Buffer.of(),
            ]),
          ),
        );
        try {
          await handOut(all, mortal(tools, { call, isAfter }));
          isAlive = true;
        } catch (error) {
          expect(error).toBeInstanceOf(Death);
          deaths += 1;
        }

        await handOut(all, tools);
        clock.advance(2 * 60 * 60_000);
        await tidyArchive(tools);

        expect(await stateOf(item), name).toBe(state);
        for (const [side, id] of files.entries()) {
          const fault = faults[side];
          expect(await fileRow(id), name).toMatchObject({
            ...{ state: fault ? 'refused' : 'ready', fault },
          });
          expect(await stored(keyOf(id)), name).toBeUndefined();
          expect(await kept(id), name).toEqual(fault ? [] : ['medium', 'original', 'small']);
        }
      }
    // Two files, what is kept of them, and what is written down about them and about the item.
    expect(deaths).toBeGreaterThan(20);
  });
});

it('keeps the facts that the contributor has written when an item comes back', async () => {
  const { ana, sent, check, settle, tools } = await world();
  const { item, files } = await sent([HARMFUL]);
  await check(files[0] ?? '');

  await settle(item);

  const { title, settlements } = (await openOwnItem(ana, item, tools)).facts;
  expect({ title, settlements }).toEqual({ title: PHOTO.title, settlements: PHOTO.settlements });
});
