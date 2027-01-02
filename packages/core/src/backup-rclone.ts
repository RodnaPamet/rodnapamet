import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { pipeline } from 'node:stream/promises';
import type { SafeStore } from './backup.ts';
import type { S3Options } from './s3.ts';

export interface RcloneOptions {
  /** Our own storage of files, with a key that only reads. */
  readonly files: S3Options;
  /** The storage of the other company, with a key that cannot take anything away for good. */
  readonly store: S3Options;
  /** Locks everything that goes there. */
  readonly key: string;
  /**
   * So many files may leave the store in one run. If more are gone from ours, something may have gone wrong, and
   * somebody has time to look.
   */
  readonly mostRemoved?: number;
}

/** With this it says that there is no such folder, or that it is empty. To this kind of storage that is the same. */
const NOTHING_THERE = 3;

/**
 * Sends files with the program "rclone", which locks them on the way: the texts of ADR 0081. It is told everything
 * through its surroundings, because every other program of the computer can read the words that it is started with.
 * What it says when it fails names only ids, and goes past our log to where the program runs.
 */
export async function rcloneStore(options: RcloneOptions): Promise<SafeStore> {
  const { files, store, key, mostRemoved = 20_000 } = options;
  const bare = { PATH: process.env['PATH'] };
  const surroundings = {
    ...bare,
    ...remote('HERE', s3(files)),
    ...remote('STORE', {
      ...s3(store),
      // In one building instead of three: this is the copy, and the cheaper of the two.
      ...(providerOf(store.endpoint) === 'Scaleway' && { STORAGE_CLASS: 'ONEZONE_IA' }),
    }),
    ...remote('LOCKED', {
      TYPE: 'crypt',
      REMOTE: `store:${store.bucket}`,
      PASSWORD: (await ask(['obscure', '-'], bare, one(key))).trim(),
      // The names are ids. Left as they are, they can be counted and compared without the key.
      ...{ FILENAME_ENCRYPTION: 'off', DIRECTORY_NAME_ENCRYPTION: 'false', SUFFIX: 'none' },
    }),
  };
  const here = `here:${files.bucket}`;
  const rclone = (args: readonly string[], input?: AsyncIterable<Uint8Array>) =>
    ask(args, surroundings, input);
  // Every file is written once and never changed, so one with the same name and size is the same.
  const same = ['--size-only', '--immutable', '--fast-list'];

  return {
    has: async (name) => {
      const names = await rclone(['lsf', `locked:${name}`]);
      return names !== '';
    },
    put: async (name, pieces) => {
      // In pieces as large as that a copy of 128 GB fits into the thousand pieces that Scaleway takes.
      await rclone(['rcat', `locked:${name}`, '--s3-chunk-size=128M'], pieces);
    },
    addGone: async () => {
      await rclone(['copy', `${here}/gone`, 'locked:files/gone', ...same]);
    },
    matchFiles: async () => {
      await rclone([
        ...['sync', here, 'locked:files', ...same, '--exclude=/gone/**'],
        `--max-delete=${String(mostRemoved)}`,
      ]);
    },
  };
}

const remote = (name: string, values: Readonly<Record<string, string>>) =>
  Object.fromEntries(
    Object.entries(values).map(([setting, value]) => [`RCLONE_CONFIG_${name}_${setting}`, value]),
  );

const s3 = ({ endpoint, region, accessKeyId, secretAccessKey }: S3Options) => ({
  ...{ TYPE: 's3', PROVIDER: providerOf(endpoint), ENDPOINT: endpoint, REGION: region },
  ...{ ACCESS_KEY_ID: accessKeyId, SECRET_ACCESS_KEY: secretAccessKey, NO_CHECK_BUCKET: 'true' },
});

/** The program knows what each company does in its own way. */
function providerOf(endpoint: string) {
  const { hostname } = new URL(endpoint);
  if (hostname === 'storage.googleapis.com') return 'GCS';
  return hostname.endsWith('.scw.cloud') ? 'Scaleway' : 'Other';
}

const one = (text: string) => Readable.from([Buffer.from(text)]);

/** Gives back what it says. Nothing, if it was asked about something that is not there. */
async function ask(
  args: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
  input: AsyncIterable<Uint8Array> = one(''),
): Promise<string> {
  // Without a name of a file it looks for none of its own settings.
  const program = spawn('rclone', [...args, '--config=', '--log-level=ERROR'], {
    env,
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const [end, said, sent] = await Promise.allSettled([
    once(program, 'close') as Promise<[number | null]>,
    buffer(program.stdout),
    pipeline(input, program.stdin).catch((error: unknown) => {
      // Otherwise it would take half of a file for a whole one.
      program.kill();
      throw error;
    }),
  ]);
  if (end.status === 'rejected') throw end.reason;
  const [code] = end.value;
  if (code === NOTHING_THERE) return '';
  // If it ended by itself, that is the reason why it took no more, and not the other way round.
  if (code) throw new Error(`rclone ${args[0] ?? ''} ended with ${String(code)}.`);
  if (sent.status === 'rejected') throw sent.reason;
  if (said.status === 'rejected') throw said.reason;
  return said.value.toString();
}
