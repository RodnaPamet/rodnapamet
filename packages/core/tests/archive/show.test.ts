import { randomUUID } from 'node:crypto';
import { VISITOR, type KeptName, type Viewer } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  checkFile,
  finishFile,
  LINK_SECONDS,
  linkTo,
  removeFile,
  sendItem,
  takeItemBack,
} from '../../src/archive/index.ts';
import { madeUpPhoto, testLinks } from '../../src/testing/index.ts';
import { fileArchive } from './tools.ts';

const { signal } = new AbortController();
const NAMES: readonly KeptName[] = ['original', 'sound', 'small', 'medium', 'large'];

/** A photograph of 900 by 600 points that has been checked, in an item that has been sent. */
async function world() {
  const all = await fileArchive();
  const item = await all.draft();
  await all.keep(item);
  const file = await all.bring(item, madeUpPhoto());
  await sendItem(all.ana, item, all.tools);
  await checkFile(file, { ...all.tools, signal });
  const tools = { ...all.tools, links: testLinks };
  const link = (viewer: Viewer, name: KeptName, id = file) => linkTo(viewer, { id, name }, tools);
  /** What somebody gets of the file at this moment. */
  const seenBy = async (viewer: Viewer) => {
    const seen: KeptName[] = [];
    for (const name of NAMES) {
      const found = await link(viewer, name).catch((error: unknown) => {
        expect(error).toMatchObject({ code: 'not_found' });
      });
      if (found) seen.push(name);
    }
    return seen;
  };
  return { ...all, tools, item, file, link, seenBy };
}

describe('a file is seen', () => {
  it('by its contributor always, and by others only as long as its item is published', async () => {
    const { ana, boyan, item, move, seenBy, tools } = await world();
    const others = async () => [await seenBy(boyan), await seenBy(VISITOR)];
    const nobody = [[], []];

    expect(await others()).toEqual(nobody);
    await move(item, 'server', 'processing');
    await move(item, 'server', 'in_review');
    expect(await others()).toEqual(nobody);
    await move(item, 'team', 'published');
    expect(await others()).toEqual([
      ['small', 'medium'],
      ['small', 'medium'],
    ]);
    expect(await seenBy(ana)).toEqual(['original', 'small', 'medium']);

    await move(item, 'team', 'hidden');
    expect(await others()).toEqual(nobody);
    await move(item, 'team', 'published');
    await takeItemBack(ana, item, tools);
    expect(await others()).toEqual(nobody);
    expect(await seenBy(ana)).toEqual(['original', 'small', 'medium']);
  });

  it('for five minutes, and the original only as something to keep', async () => {
    const { ana, clock, file, link } = await world();
    const until = new Date(clock.now().getTime() + LINK_SECONDS * 1000).toISOString();

    expect(await link(ana, 'small')).toEqual({
      ...{ address: `https://files.invalid/copies/${file}/small?for=300`, until },
    });
    expect(await link(ana, 'original')).toEqual({
      ...{ address: `https://files.invalid/originals/${file}?for=300&save`, until },
    });
  });

  it('as a recording if it is one', async () => {
    const { ana, announce, deliver, draft, tools, link } = await world();
    const item = await draft('audio');
    const song = Buffer.from('ID3 a made-up song');
    const { id } = await announce(item, song, { type: 'audio/mpeg' });
    await deliver(id, song, [1]);
    await finishFile(ana, id, tools);
    await expect(link(ana, 'sound', id), 'before it is checked').rejects.toMatchObject({
      code: 'not_found',
    });

    await checkFile(id, { ...tools, signal });

    expect((await link(ana, 'sound', id)).address).toContain(`copies/${id}/sound`);
    await expect(link(ana, 'small', id)).rejects.toMatchObject({ code: 'not_found' });
  });
});

it('nobody learns whether there is a file that they may not see', async () => {
  const { ana, boyan, file, item, link, tools } = await world();
  const refusalOf = (id: string) => link(boyan, 'small', id).catch((error: unknown) => error);

  expect(await refusalOf(file)).toEqual(await refusalOf(randomUUID()));

  await takeItemBack(ana, item, tools);
  await removeFile(ana, file, tools);
  await expect(link(ana, 'original')).rejects.toMatchObject({ code: 'not_found' });
});
