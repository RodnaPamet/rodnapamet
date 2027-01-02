import { randomBytes, randomUUID } from 'node:crypto';
import { FileExists, type FileStore } from './files.ts';
import { INCOMING, type ArrivedPart, type Quarantine } from './quarantine.ts';

/**
 * Tries with small files of our own whether a storage does what the rest of our code relies on. Two storages that
 * speak the same language differ just there, and nothing else would tell: one that replaces an original says "done"
 * as politely as any other. The answer names what it does wrong, each to be read after "The storage …". It fails if
 * the storage cannot be asked at all.
 */
export async function brokenPromises(
  files: FileStore,
  quarantine: Quarantine | undefined,
  siteUrl: string,
  signal: AbortSignal,
): Promise<readonly string[]> {
  return [
    ...(await ofFiles(files)),
    ...(quarantine ? await ofQuarantine(quarantine, new URL(siteUrl).origin, signal) : []),
  ];
}

const TYPE = 'application/octet-stream';
const FOLDER = 'trials';

async function ofFiles(files: FileStore): Promise<readonly string[]> {
  const key = `${FOLDER}/${randomUUID()}`;
  const [first, second] = [randomBytes(40), randomBytes(40)];
  const isKept = async () => {
    const file = await files.read(key);
    return file?.type === TYPE && first.equals(file.bytes);
  };
  const broken: string[] = [];
  try {
    await files.put(key, { bytes: first, type: TYPE });
    if (!(await isKept())) broken.push('gives back something else than it has got');
    if (!(await isRefused(files.put(key, { bytes: second, type: TYPE }))) || !(await isKept())) {
      broken.push('replaces a file that is already there');
    }
    if (!(await has(files.list(FOLDER), key))) broken.push('does not list what it has');
  } finally {
    await files.remove(key);
  }
  if (await files.read(key)) broken.push('still has a file that was removed');
  return broken;
}

async function ofQuarantine(
  quarantine: Quarantine,
  site: string,
  signal: AbortSignal,
): Promise<readonly string[]> {
  const key = `${INCOMING}/${randomUUID()}`;
  const bytes = randomBytes(40);
  const upload = { key, id: await quarantine.begin(key, TYPE) };
  const broken: string[] = [];
  try {
    const address = await quarantine.address(upload, { number: 1, size: bytes.length });
    const ask = async (how: RequestInit) => {
      const { ok, headers, body } = await fetch(address, { ...how, signal });
      await body?.cancel();
      // Without this a browser does not let a page of the site send, or does not tell it what has become of it.
      const isForUs = [site, '*'].includes(headers.get('access-control-allow-origin') ?? '');
      return { ok, isForUs };
    };
    const send = (content: Uint8Array) =>
      ask({ method: 'PUT', headers: { origin: site }, body: Uint8Array.from(content) });

    if ((await send(Buffer.concat([bytes, bytes]))).ok) {
      broken.push('takes more from a browser than the address was made for');
    }
    // A browser asks this first, because the storage is not a part of our site.
    const wish = { origin: site, 'access-control-request-method': 'PUT' };
    const leave = await ask({ method: 'OPTIONS', headers: wish });
    const answer = await send(bytes);
    if (!leave.ok || !leave.isForUs || !answer.isForUs) {
      broken.push('does not let the pages of the site send anything to it');
    }
    const parts = await quarantine.parts(upload);
    if (!answer.ok || !isOnly(bytes.length, parts)) {
      broken.push('does not take what a browser may send');
    } else {
      await quarantine.finish(upload, parts);
      if (!bytes.equals(await contentOf(quarantine, key))) {
        broken.push('puts a file together in another way than it was sent');
      }
    }
  } finally {
    await quarantine.giveUp(upload);
    await quarantine.remove(key);
  }
  if ((await quarantine.size(key)) !== undefined || (await quarantine.parts(upload))) {
    broken.push('still has a sent file that was removed');
  }
  return broken;
}

/** Whether the storage has said that there is a file already. Any other mistake is none of its answers. */
async function isRefused(work: Promise<void>): Promise<boolean> {
  try {
    await work;
    return false;
  } catch (error) {
    if (error instanceof FileExists) return true;
    throw error;
  }
}

async function has(keys: AsyncIterable<string>, wanted: string): Promise<boolean> {
  for await (const key of keys) if (key === wanted) return true;
  return false;
}

function isOnly(
  size: number,
  parts: readonly ArrivedPart[] | undefined,
): parts is readonly ArrivedPart[] {
  return parts?.length === 1 && parts[0]?.size === size;
}

async function contentOf(quarantine: Quarantine, key: string): Promise<Uint8Array> {
  const pieces = [];
  for await (const piece of (await quarantine.read(key)) ?? []) pieces.push(piece);
  return Buffer.concat(pieces);
}
