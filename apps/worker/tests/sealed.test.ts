import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { testDatabase } from '@rodnapamet/db/testing';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { run } from '../src/command.ts';
import { testTools } from './tools.ts';

/** Something that is sealed, with one file, and a place for it on our disk. */
async function sealed() {
  const database = await testDatabase();
  const tools = testTools();
  const [item, file] = [randomUUID(), randomUUID()];
  await database.admin.query(
    `INSERT INTO item_seal (item_id, member_id, sealed_at, sealed_by, explanation, kept, files, keep_until)
     VALUES ($1, gen_random_uuid(), now(), gen_random_uuid(), 'Something for the police alone.', $2, $3, '2099-03-01')`,
    [item, { title: 'A secret', files: [{ id: file, type: 'image/jpeg' }] }, [file]],
  );
  const above = await mkdtemp(path.join(tmpdir(), 'sealed-'));
  onTestFinished(() => rm(above, { recursive: true }));
  const folder = path.join(above, 'for-the-police');
  const lines: string[] = [];
  const bringOut = async (
    number: string = item,
    ownerUrl: string | undefined = database.urls.owner,
  ) => {
    lines.length = 0;
    const code = await run(['sealed', number, folder], {
      ...{ database, tools, log: vi.fn(), ownerUrl, stop: new AbortController().signal },
      print: (line) => lines.push(line),
    });
    return { code, text: lines.join('\n') };
  };
  const arrive = () =>
    tools.files.put(`originals/${file}`, { bytes: Buffer.of(1, 2, 3), type: 'image/jpeg' });
  return { file, folder, bringOut, arrive };
}

describe('sealed', () => {
  it('brings everything into a folder of its own, and prints nothing of it', async () => {
    const { file, folder, bringOut, arrive } = await sealed();
    await arrive();
    expect(await bringOut()).toEqual({
      ...{ code: 0, text: 'Brought out 1 files and record.json. Kept until 2099-03-01.' },
    });
    expect((await readdir(folder)).toSorted()).toEqual([file, 'record.json'].toSorted());
    expect((await stat(folder)).mode & 0o777).toBe(0o700);
    expect([...(await readFile(path.join(folder, file)))]).toEqual([1, 2, 3]);
    const record = JSON.parse(await readFile(path.join(folder, 'record.json'), 'utf8')) as object;
    expect(record).toMatchObject({
      explanation: 'Something for the police alone.',
      kept: { title: 'A secret' },
    });
    // Nothing that lies there is ever replaced.
    await expect(bringOut()).rejects.toThrow('EEXIST');
  });

  it('says so when a file is missing', async () => {
    const { bringOut } = await sealed();
    const { code, text } = await bringOut();
    expect(code).toBe(1);
    expect(text).toContain('1 files are missing in the storage.');
  });

  it('knows nothing else, and needs the key of the owner', async () => {
    const { bringOut } = await sealed();
    const nothing = { code: 1, text: 'Nothing with this number is sealed.' };
    expect(await bringOut(randomUUID())).toEqual(nothing);
    expect(await bringOut('1 OR true')).toEqual(nothing);
    expect(await bringOut(randomUUID(), '')).toMatchObject({
      text: expect.stringContaining('OWNER_DATABASE_URL') as string,
    });
  });
});
