import { beforeEach, describe, expect, inject, it, vi } from 'vitest';
import { s3Files } from '../src/files-s3.ts';
import { FileExists, type FileStore } from '../src/files.ts';
import { brokenPromises } from '../src/promises.ts';
import { s3Quarantine } from '../src/quarantine-s3.ts';
import type { Quarantine } from '../src/quarantine.ts';
import { memoryFiles, memoryQuarantine } from '../src/testing/index.ts';

const SITE = 'http://localhost:3000/';
const { signal } = new AbortController();

describe('a real storage', () => {
  const ask = (site: string) =>
    brokenPromises(s3Files(inject('storage')), s3Quarantine(inject('storage')), site, signal);

  it('keeps what it promises', async () => {
    expect(await ask(SITE)).toEqual([]);
  });

  it('is not ready for a site whose pages may not send anything to it', async () => {
    expect(await ask('https://other.example')).toEqual([
      'does not let the pages of the site send anything to it',
    ]);
  });
});

describe('a storage', () => {
  let files: FileStore;
  let quarantine: Quarantine;
  /** What it says to a browser: the status, and for which site. */
  let says: (method: string, address: string, content: Uint8Array) => Promise<[number, string?]>;

  beforeEach(() => {
    files = memoryFiles();
    const waiting = memoryQuarantine();
    quarantine = waiting;
    says = async (method, address, content) => [
      method === 'PUT' ? await waiting.receive(address, content) : 200,
      'http://localhost:3000',
    ];
    vi.stubGlobal('fetch', async (address: string, { method = '', body }: RequestInit) => {
      const [status, site] = await says(method, address, (body ?? new Uint8Array()) as Uint8Array);
      return new Response('', {
        status,
        headers: site === undefined ? {} : { 'access-control-allow-origin': site },
      });
    });
    return () => {
      vi.unstubAllGlobals();
    };
  });

  const ask = () => brokenPromises(files, quarantine, SITE, signal);

  it('leaves nothing behind when it was tried', async () => {
    expect(await ask()).toEqual([]);
    expect((await files.list('trials')[Symbol.asyncIterator]().next()).done).toBe(true);
    for (const left of [quarantine.unfinished(), quarantine.finished()]) {
      expect((await left[Symbol.asyncIterator]().next()).done).toBe(true);
    }
  });

  it('is tried without the files that strangers send where none can arrive', async () => {
    expect(await brokenPromises(files, undefined, SITE, signal)).toEqual([]);
  });

  it('may say that every site can send to it', async () => {
    const before = says;
    says = async (...asked) => [(await before(...asked))[0], '*'];
    expect(await ask()).toEqual([]);
  });

  const faults: Record<string, () => void> = {
    'gives back something else than it has got': () => {
      const { read } = files;
      files = {
        ...files,
        read: async (key) => {
          const file = await read(key);
          return file && { ...file, type: 'image/png' };
        },
      };
    },
    'replaces a file that is already there': () => {
      const { put, remove } = files;
      files = {
        ...files,
        put: async (key, file) => {
          await remove(key);
          await put(key, file);
        },
      };
    },
    'does not list what it has': () => {
      files = { ...files, list: () => memoryFiles().list('trials') };
    },
    'still has a file that was removed': () => {
      files = { ...files, remove: () => Promise.resolve() };
    },
    'takes more from a browser than the address was made for': () => {
      const before = says;
      says = (method, address, content) =>
        content.length > 40
          ? Promise.resolve([200, 'http://localhost:3000'])
          : before(method, address, content);
    },
    'does not let the pages of the site send anything to it': () => {
      const before = says;
      says = async (...asked) => [(await before(...asked))[0]];
    },
    'does not take what a browser may send': () => {
      says = (method) => Promise.resolve([method === 'PUT' ? 403 : 200, '*']);
    },
    'puts a file together in another way than it was sent': () => {
      quarantine = { ...quarantine, read: () => Promise.resolve(undefined) };
    },
    'still has a sent file that was removed': () => {
      quarantine = { ...quarantine, remove: () => Promise.resolve() };
    },
  };

  it.each(Object.entries(faults))('is found out if it %s', async (sentence, goWrong) => {
    goWrong();
    expect(await ask()).toContain(sentence);
  });

  it('that refuses a second file and replaces it all the same is found out', async () => {
    const { put, remove } = files;
    let times = 0;
    files = {
      ...files,
      put: async (key, file) => {
        times += 1;
        await remove(key);
        await put(key, file);
        if (times > 1) throw new FileExists();
      },
    };
    expect(await ask()).toContain('replaces a file that is already there');
  });

  it('that cannot be asked is not taken for one that refuses', async () => {
    const { put } = files;
    let times = 0;
    files = {
      ...files,
      put: (key, file) => {
        times += 1;
        return times > 1 ? Promise.reject(new Error('The line is gone.')) : put(key, file);
      },
    };
    await expect(ask()).rejects.toThrow('The line is gone.');
  });
});
