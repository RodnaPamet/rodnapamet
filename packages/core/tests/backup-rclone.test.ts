import { pretend } from '@rodnapamet/db/testing/programs';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rcloneStore } from '../src/backup-rclone.ts';

/*
 * Not every computer has this program, so these tests pretend it. deploy/try.sh sends a whole database and files
 * with the real one, and brings them back.
 */

afterEach(() => {
  vi.unstubAllEnvs();
});

const KEY = 'locks everything that leaves this computer';
const storage = (endpoint: string, bucket: string) => ({
  ...{ endpoint, bucket, region: 'eu' },
  ...{ accessKeyId: `id-${bucket}`, secretAccessKey: `opens-${bucket}` },
});
const OURS = storage('https://storage.googleapis.com', 'ours');
const THEIRS = storage('https://s3.fr-par.scw.cloud', 'theirs');

/** What the program does when it is asked to hide a key. After that comes what the test wants of it. */
const HIDES = 'if [ "$1" = obscure ]; then echo "hidden $(cat)"; exit; fi';
const ALWAYS = '--config= --log-level=ERROR';

async function store(script = '', options: { mostRemoved?: number } = {}) {
  vi.stubEnv('SECRET_OF_OTHERS', 'not for this program');
  const program = pretend('rclone', `${HIDES}\n${script}`);
  const made = await rcloneStore({ files: OURS, store: THEIRS, key: KEY, ...options });
  return { ...program, store: made, last: () => program.started().at(-1) };
}

const pieces = (...texts: string[]) => Readable.from(texts.map((text) => Buffer.from(text)));

describe('a store that is reached with rclone', () => {
  it('tells it the keys only through what is around it, and nothing else', async () => {
    const all = await store();
    await all.store.addGone();

    expect(all.started().join('\n')).not.toMatch(/opens|locks|hidden/u);
    const around = all.around();
    expect(around).toMatchObject({
      RCLONE_CONFIG_HERE_TYPE: 's3',
      RCLONE_CONFIG_HERE_PROVIDER: 'GCS',
      RCLONE_CONFIG_HERE_ENDPOINT: OURS.endpoint,
      RCLONE_CONFIG_HERE_SECRET_ACCESS_KEY: OURS.secretAccessKey,
      RCLONE_CONFIG_STORE_PROVIDER: 'Scaleway',
      RCLONE_CONFIG_STORE_ACCESS_KEY_ID: 'id-theirs',
      RCLONE_CONFIG_STORE_STORAGE_CLASS: 'ONEZONE_IA',
      RCLONE_CONFIG_LOCKED_TYPE: 'crypt',
      RCLONE_CONFIG_LOCKED_REMOTE: 'store:theirs',
      RCLONE_CONFIG_LOCKED_PASSWORD: `hidden ${KEY}`,
    });
    expect(around).not.toHaveProperty('RCLONE_CONFIG_HERE_STORAGE_CLASS');
    expect(around).not.toHaveProperty('SECRET_OF_OTHERS');
  });

  it('asks nothing special of a company that it does not know', async () => {
    const program = pretend('rclone', HIDES);
    const theirs = storage('https://files.invalid', 'theirs');
    const other = await rcloneStore({ files: OURS, store: theirs, key: KEY });
    await other.addGone();

    expect(program.around()).toMatchObject({ RCLONE_CONFIG_STORE_PROVIDER: 'Other' });
    expect(program.around()).not.toHaveProperty('RCLONE_CONFIG_STORE_STORAGE_CLASS');
  });

  it.each([
    ['there', 'echo a.json', true],
    ['not there', 'exit 3', false],
    ['not there, as some say it', '', false],
  ])('knows that a file is %s', async (_, script, isThere) => {
    const all = await store(script);

    expect(await all.store.has('done/a.json')).toBe(isThere);
    expect(all.last()).toBe(`lsf locked:done/a.json ${ALWAYS}`);
  });

  it('hands a file over bit by bit', async () => {
    const all = await store('cat > "$(dirname "$0")/got"');
    await all.store.put('database/a.dump', pieces('one ', 'two'));

    expect(readFileSync(path.join(all.folder, 'got'), 'utf8')).toBe('one two');
    expect(all.last()).toBe(`rcat locked:database/a.dump --s3-chunk-size=128M ${ALWAYS}`);
  });

  it('only ever adds to the lists of who is gone, and makes the files match without them', async () => {
    const all = await store();
    await all.store.addGone();
    expect(all.last()).toBe(
      `copy here:ours/gone locked:files/gone --size-only --immutable --fast-list ${ALWAYS}`,
    );

    await all.store.matchFiles();
    expect(all.last()).toBe(
      'sync here:ours locked:files --size-only --immutable --fast-list --exclude=/gone/** ' +
        `--max-delete=20000 ${ALWAYS}`,
    );
  });

  it('takes away only so many files at once as it is told', async () => {
    const all = await store('', { mostRemoved: 3 });
    await all.store.matchFiles();

    expect(all.last()).toContain('--max-delete=3 ');
  });

  it('fails where the program fails, without the keys', async () => {
    const all = await store('exit 7');

    await expect(all.store.matchFiles()).rejects.toThrow('rclone sync ended with 7.');
    // It also fails if it listened to nothing of what it should have kept.
    const much = pieces(...Array.from({ length: 64 }, () => 'x'.repeat(65_536)));
    await expect(all.store.put('a', much)).rejects.toThrow('rclone rcat ended with 7.');
  });

  it('never keeps half of a file when the other half does not come', async () => {
    const all = await store('cat > /dev/null; touch "$(dirname "$0")/kept"');
    async function* half() {
      yield Buffer.from('half');
      await Promise.reject(new Error('the database is away'));
    }

    await expect(all.store.put('a', half())).rejects.toThrow('the database is away');
    expect(() => readFileSync(path.join(all.folder, 'kept'))).toThrow('ENOENT');
  });

  it('says that the program is missing', async () => {
    vi.stubEnv('PATH', '/nowhere');
    await expect(rcloneStore({ files: OURS, store: THEIRS, key: KEY })).rejects.toThrow('ENOENT');
  });
});
