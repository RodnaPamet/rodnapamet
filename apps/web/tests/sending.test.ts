import { randomBytes, randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import { beginItem, checkFile, keyOf } from '@rodnapamet/core/archive';
import {
  memoryFiles,
  memoryQuarantine,
  testClock,
  testConverters,
  testScanner,
  type MemoryQuarantine,
} from '@rodnapamet/core/testing';
import { PART_SIZE, type ItemKind } from '@rodnapamet/domain';
import { seededRandom } from '@rodnapamet/domain/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Put } from '../src/uploads/put.ts';
import type { Course, Sending, Sent } from '../src/uploads/send.ts';
import { bring, connect } from './connect.ts';
import { BOYAN, join, theDatabase } from './people.ts';

const here = vi.hoisted((): { quarantine?: MemoryQuarantine } => ({}));
vi.mock('@rodnapamet/core/quarantine/s3', () => ({ s3Quarantine: () => here.quarantine }));

const MINUTE = 60 * 1000;
const PATHS = {
  announce: api.announceFile.path,
  addresses: api.askForAddresses.path,
  arrival: api.fileHasArrived.path,
};

/** The clock of the storage, by which addresses grow old. */
let clock = testClock();
let quarantine = memoryQuarantine(clock);
let boyan: Awaited<ReturnType<typeof join>>;
let album: string;

/** What goes wrong with a question to our site. Without it the question arrives, and so does the answer. */
let trouble: () => 'question' | 'answer' | undefined;
/** How many questions our site has heard. */
let asked: number;

beforeEach(async () => {
  [clock, trouble, asked] = [testClock(), () => undefined, 0];
  quarantine = memoryQuarantine(clock);
  here.quarantine = quarantine;
  boyan = await join(BOYAN);
  await boyan.ask(api.fillInProfile, { body: { name: 'Боян Примеров', bornOn: '1980-05-24' } });
  album = await draft('album');
  vi.stubGlobal('fetch', async (to: string, init: RequestInit) => {
    const lost = trouble();
    if (lost === 'question') throw new TypeError('Failed to fetch');
    asked += 1;
    const headers = { ...init.headers, cookie: boyan.cookies() };
    const answer = await bring(
      new Request(new URL(to, 'https://example.test'), { ...init, headers }),
    );
    if (lost === 'answer') throw new TypeError('Failed to fetch');
    return answer;
  });
});

/** The only one here. */
async function member() {
  const { rows } = await theDatabase().admin.query<{ id: string }>('SELECT id FROM member');
  return { kind: 'member', id: rows[0]?.id ?? expect.fail() } as const;
}

const draft = async (kind: ItemKind) =>
  beginItem(await member(), kind, { database: theDatabase(), clock: { now: () => new Date() } });

/** A photograph begins like this. What comes after it nobody looks at yet. */
const BEGINNING = [0xff, 0xd8, 0xff];
const SHORTEST = BEGINNING.length;
function bytesOf(size: number): Buffer<ArrayBuffer> {
  const bytes = randomBytes(size);
  bytes.set(BEGINNING);
  return bytes;
}

const photo = (bytes: Uint8Array<ArrayBuffer>) =>
  new File([bytes], 'баба и дядо.jpg', { type: 'image/jpeg' });

/** What a page does that is open, with a connection on which only "put" can break. */
async function send(file: File, put: Put, more: Partial<Sending> = {}, rest = noRest()) {
  const { sendFile } = await import('../src/uploads/send.ts');
  const { signal } = new AbortController();
  const sending = { item: album, kind: 'album', paths: PATHS, signal, onCourse: vi.fn() } as const;
  return sendFile(file, { ...sending, ...more }, { put, rest });
}
/** Nobody has to wait in a test. */
const noRest = () => vi.fn<(milliseconds: number) => Promise<boolean>>().mockResolvedValue(false);

/** A connection on which nothing breaks. */
const put: Put = async (address, bytes, { onSent }) => {
  onSent(bytes.size);
  return (await quarantine.receive(address, await bytes.bytes())) === 200;
};

/** What has arrived, byte for byte, after the worker has looked at it. */
async function arrived(sent: Sent) {
  if (sent.outcome !== 'arrived') return expect.fail(sent.outcome);
  const [database, { signal }] = [theDatabase(), new AbortController()];
  await checkFile(sent.id, {
    ...{ database, clock, quarantine, signal, files: memoryFiles() },
    ...{ scanner: testScanner, converters: testConverters },
  });
  const { rows } = await database.admin.query<{ state: string }>(
    'SELECT state FROM archive_file WHERE id = $1',
    [sent.id],
  );
  const pieces: Uint8Array[] = [];
  for await (const piece of (await quarantine.read(keyOf(sent.id))) ?? []) pieces.push(piece);
  await quarantine.remove(keyOf(sent.id));
  return { state: rows[0]?.state, bytes: Buffer.concat(pieces) };
}

async function expectSame(sent: Sent, bytes: Uint8Array) {
  const there = await arrived(sent);
  expect(there.state).toBe('ready');
  // Not with "toEqual", which would compare and print millions of numbers.
  expect(there.bytes.equals(bytes)).toBe(true);
}

it(
  'brings the very same file there after two hundred interruptions',
  { timeout: 120_000 },
  async () => {
    const random = seededRandom(52);
    const seen = new Map<string, number>();
    const count = () => [...seen.values()].reduce((sum, times) => sum + times, 0);
    /** Something may go wrong, as long as it has not gone wrong two hundred times. */
    const interrupted = <Kind extends string>(...kinds: [Kind, ...Kind[]]): Kind | undefined => {
      if (count() >= 200 || random.chance(0.5)) return undefined;
      const kind = random.pick(kinds);
      seen.set(kind, (seen.get(kind) ?? 0) + 1);
      return kind;
    };
    let page = new AbortController();
    const shaky: Put = async (address, bytes, course) => {
      const what = interrupted('cut', 'lost', 'late', 'closed', 'given up');
      if (what === 'late') clock.advance(61 * MINUTE);
      if (what === 'closed') page.abort();
      if (what === 'given up') {
        for await (const upload of quarantine.unfinished()) await quarantine.giveUp(upload);
      }
      if (what === 'cut' || what === 'closed') {
        course.onSent(random.int(0, bytes.size - 1));
        return false;
      }
      return (await put(address, bytes, course)) && what !== 'lost';
    };
    trouble = () => interrupted('question', 'answer');

    let files = 0;
    while (count() < 200) {
      const bytes = bytesOf(Math.max(SHORTEST, random.int(1, 5 * PART_SIZE)));
      let sent: Sent = { outcome: 'stopped' };
      // The member opens the page again, or presses the button again.
      while (sent.outcome === 'stopped' || sent.outcome === 'unfinished') {
        page = new AbortController();
        sent = await send(photo(bytes), shaky, { signal: page.signal });
      }
      await expectSame(sent, bytes);
      files += 1;
    }

    expect(files).toBeGreaterThan(5);
    expect([...seen.keys()].toSorted()).toEqual([
      'answer',
      'closed',
      'cut',
      'given up',
      'late',
      'lost',
      'question',
    ]);
  },
);

describe('around the ends of the parts', () => {
  const ENDS = [1, 2].map((part) => part * PART_SIZE);
  const around = ENDS.flatMap((end) => [end - 1, end, end + 1]);

  it.each([SHORTEST, ...around])('a file of %i bytes arrives as it was', async (size) => {
    const bytes = bytesOf(size);
    await expectSame(await send(photo(bytes), put), bytes);
  });

  it.each(around)('a connection may break after %i bytes', async (end) => {
    const bytes = bytesOf(3 * PART_SIZE - 5);
    let isBroken = false;
    const breaking: Put = async (address, part, course) => {
      const number = Number(new URL(address).pathname.split('/')[2]);
      const left = end - (number - 1) * PART_SIZE;
      if (isBroken || left <= 0 || left > part.size) return put(address, part, course);
      isBroken = true;
      if (left === part.size) await put(address, part, course);
      return false;
    };
    await expectSame(await send(photo(bytes), breaking), bytes);
    expect(isBroken).toBe(true);
  });
});

describe('what the page hears', () => {
  const bytes = bytesOf(PART_SIZE + 9);
  const broken: Put = () => Promise.resolve(false);

  it('is that this can not be sent, before anything has left', async () => {
    const [film, text] = [{ type: 'video/mp4' }, { type: 'text/plain' }];
    expect(await send(new File([bytes], 'сватба.mp4', film), put)).toEqual({
      ...{ outcome: 'wrong', wrong: 'film' },
    });
    expect(await send(new File([bytes], 'песен.txt', text), put)).toMatchObject({ wrong: 'type' });
    expect(await send(photo(new Uint8Array()), put)).toMatchObject({ wrong: 'size' });

    vi.spyOn(Blob.prototype, 'arrayBuffer').mockRejectedValue(new Error('It was moved.'));
    expect(await send(photo(bytes), put)).toEqual({ outcome: 'unreadable' });
    expect(asked).toBe(0);
  });

  it('is what the server says about the item', async () => {
    const item = await draft('photo');
    const more = { item, kind: 'photo' } as const;
    const face = await send(photo(bytesOf(5)), put, more);
    expect(face).toMatchObject({ outcome: 'arrived' });
    expect(await send(photo(bytesOf(5)), put, more)).toMatchObject({ outcome: 'arrived' });
    expect(await send(photo(bytesOf(5)), put, more)).toEqual({
      ...{ outcome: 'wrong', wrong: 'files' },
    });
    const isSent = `UPDATE archive_item SET state = 'uploaded', title = 'Сватба', holder = 'contributor',
      rights = 'own_work', shows_living = false, sent_at = CURRENT_TIMESTAMP WHERE id = '${item}'`;
    await theDatabase().as('rodnapamet_app', (await member()).id, isSent);
    expect(await send(photo(bytes), put, more)).toEqual({ outcome: 'taken' });
    expect(await send(photo(bytes), put, { item: randomUUID() })).toEqual({ outcome: 'gone' });
    boyan = connect();
    expect(await send(photo(bytes), put)).toEqual({ outcome: 'notYou' });
  });

  it('is that we have the same file already, and where', async () => {
    const [first, second] = [await draft('photo'), await draft('photo')];
    const more = { kind: 'photo' } as const;
    await send(photo(bytes), put, { ...more, item: first });
    expect(await send(photo(bytes), put, { ...more, item: second })).toEqual({
      ...{ outcome: 'double', item: first },
    });
  });

  it('is that we do not take the file, if we know it by then', async () => {
    const quick: Put = async () => {
      await theDatabase().admin.query(
        `UPDATE archive_file SET state = 'refused', fault = 'harmful', arrived_at = now(), checked_at = now()`,
      );
      return true;
    };
    expect(await send(photo(bytesOf(9)), quick)).toMatchObject({
      ...{ outcome: 'refused', fault: 'harmful' },
    });
  });

  it('is how far it is, and what stays there while it waits', async () => {
    const [courses, tries] = [Array<Course>(), Array<string>()];
    const once: Put = (address, part, course) => {
      tries.push(address);
      return part.size > 9 || tries.length > 2
        ? put(address, part, course)
        : broken(address, part, course);
    };
    const onCourse = (course: Course) => courses.push(course);
    expect(await send(photo(bytes), once, { onCourse })).toMatchObject({ outcome: 'arrived' });

    expect(courses[0]).toEqual({ now: 'reading', sent: 0 });
    expect(courses.filter(({ now }) => now === 'waiting')).toEqual([
      { now: 'waiting', sent: PART_SIZE },
    ]);
    expect(courses.at(-1)).toEqual({ now: 'sending', sent: bytes.length });
    // The part that was there is not sent again.
    expect(tries).toHaveLength(3);
  });

  it('is after some minutes that the connection does not come back, and then it can go on', async () => {
    const rest = noRest();
    expect(await send(photo(bytes), broken, {}, rest)).toEqual({ outcome: 'unfinished' });
    expect(rest.mock.calls.map(([milliseconds]) => milliseconds / 1000)).toEqual([
      ...[1, 2, 4, 8, 15, 30, 30, 30, 30, 30, 30],
    ]);
    await expectSame(await send(photo(bytes), put), bytes);
  });

  it('is nothing for as long as the browser itself knows that there is no connection', async () => {
    const rest = noRest();
    for (let hour = 0; hour < 60; hour += 1) rest.mockResolvedValueOnce(true);
    trouble = () => (rest.mock.calls.length < 60 ? 'question' : undefined);
    expect(await send(photo(bytes), put, {}, rest)).toMatchObject({ outcome: 'arrived' });
    expect(rest).toHaveBeenCalledTimes(60);
  });

  it('is that somebody stopped it', async () => {
    const page = new AbortController();
    const stopped: Put = (...sent) => {
      page.abort();
      return broken(...sent);
    };
    const { signal } = page;
    expect(await send(photo(bytes), stopped, { signal })).toEqual({ outcome: 'stopped' });
  });
});
