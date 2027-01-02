import { randomBytes, randomUUID } from 'node:crypto';
import { newMember, testDatabase } from '@rodnapamet/db/testing';
import { PLANTERS, plantAreas } from '@rodnapamet/db/testing/planters';
import {
  canFileMove,
  PART_SIZE,
  type FileState,
  type FileType,
  type ItemFacts,
  type ItemKind,
  type ItemState,
  type Member,
  type Mover,
} from '@rodnapamet/domain';
import {
  addressesOf,
  beginFile,
  beginItem,
  fingerprintOf,
  finishFile,
  keepDraft,
  keepInterview,
  keptKey,
  moveItem,
  openOwnItem,
  sendItem,
  type InterviewWish,
  type ItemDraft,
  type MentionWish,
  type SpeakerWish,
} from '../../src/archive/index.ts';
import { agreeToRecording, type RecordingWish } from '../../src/consent/index.ts';
import {
  memoryFiles,
  memoryQuarantine,
  testClock,
  testConverters,
  testScanner,
} from '../../src/testing/index.ts';

export const [TRYAVNA, BELITSA, MERGED] = ['11', '12', '15'];

/** A made-up photograph of which everything has been told. */
export const FACTS: ItemFacts = {
  ...{ kind: 'photo', title: 'Жътва край реката', description: 'Намерена в стар куфар.' },
  ...{ dated: 'лятото на 1903 г.', date: { edtf: '1903-07', calendar: 'unknown' } },
  ...{ settlements: [BELITSA], holder: 'contributor', institution: null, source: null },
  ...{ rights: 'author_unknown', rightsNote: null, language: null, showsLiving: false },
};

export const PHOTO: ItemDraft = { ...FACTS, mentions: [] };

/** Somebody made up who stands in the middle of the photograph. */
export const DONKA: MentionWish = {
  ...{ role: 'shown', name: 'Донка Примерова', declared: 'deceased', bornIn: 1880, diedIn: 1951 },
  position: { x: 500, y: 300 },
};

/** Another test may bring its own database, and somebody who is a member in it already and stands for Ana. */
export interface World {
  readonly ana: Member;
  readonly clock: ReturnType<typeof testClock>;
  readonly database: Awaited<ReturnType<typeof testDatabase>>;
}

/** Ana and Boyan, who bring things to the archive. */
export async function archive(world?: World) {
  const { database, clock } = world ?? { database: await testDatabase(), clock: testClock() };
  await plantAreas(database);
  const [ana, boyan] = [world?.ana ?? newMember(), newMember()];
  for (const member of world ? [boyan] : [ana, boyan]) await PLANTERS['member']?.(database, member);
  const tools = { database, clock };

  const open = (id: string, member = ana) => openOwnItem(member, id, tools);
  const keep = (id: string, changes: Partial<ItemDraft> = {}, member = ana) =>
    keepDraft(member, id, { ...PHOTO, ...changes }, tools);
  /** A photograph that has come with an item, without having been sent. */
  const plantFile = async (item: string, state: FileState = 'arrived', position = 1) => {
    const id = randomUUID();
    const isChecked = canFileMove('arrived', state);
    await database.admin.query(
      `INSERT INTO archive_file (id, item_id, member_id, position, type, size, fingerprint, state,
         begun_at, touched_at, arrived_at, checked_at, fault)
       SELECT $1, id, member_id, $7, 'image/jpeg', 1000, sha256(uuid_send($1)), $3, $8::timestamptz, $8::timestamptz,
         CASE WHEN $4 THEN $8::timestamptz END, CASE WHEN $5 THEN $8::timestamptz END,
         CASE WHEN $6 THEN 'incomplete'::file_fault END
       FROM archive_item WHERE id = $2`,
      [id, item, state, state !== 'awaited', isChecked, state === 'refused', position, clock.now()],
    );
    return id;
  };
  /** A draft with one photograph, of Ana if nobody else is named. */
  const begin = async (changes: Partial<ItemDraft> = {}, member = ana) => {
    const id = await beginItem(member, { kind: 'photo' }, tools);
    await keep(id, changes, member);
    await plantFile(id);
    return id;
  };
  /** Moves an item as our programs or our team do. */
  const move = (id: string, mover: Mover, to: ItemState) =>
    database.withSystem('A test of the archive', (tx) =>
      moveItem(tx, mover, { id, to, now: clock.now() }),
    );
  /** An item that everybody can see. */
  const published = async (changes: Partial<ItemDraft> = {}) => {
    const id = await begin(changes);
    await sendItem(ana, id, tools);
    await move(id, 'server', 'processing');
    await move(id, 'server', 'published');
    return id;
  };
  /** Everything that the database keeps of an item. */
  const row = async (id: string) =>
    (
      await database.admin.query<Record<string, unknown>>(
        `SELECT *, earliest::text, latest::text FROM archive_item WHERE id = $1`,
        [id],
      )
    ).rows[0];
  /** How many rows tell of an item, beside its own. */
  const rest = async () =>
    (
      await database.admin.query<{ people: number; places: number }>(
        `SELECT (SELECT count(*)::int FROM person_mention) AS people,
          (SELECT count(*)::int FROM archive_item_settlement) AS places`,
      )
    ).rows[0];
  return {
    ...{ ana, boyan, database, clock, tools },
    ...{ open, keep, begin, plantFile, move, published, row, rest },
  };
}

/** A made-up interview, as far as it is told like a photograph. */
export const TALK: ItemDraft = {
  ...PHOTO,
  ...{ kind: 'audio', title: 'Как се месеше хляб', description: null, dated: null, date: null },
  ...{ rights: 'own_work', language: 'bg', showsLiving: true },
};

/** Somebody made up whom Ana has asked. */
export const granny = (changes: Partial<SpeakerWish> = {}): SpeakerWish => ({
  ...{ id: randomUUID(), name: 'Донка Примерова', declared: 'living', bornIn: 1940, diedIn: null },
  ...{ age: 86, relation: 'grandparent', home: TRYAVNA, shownAs: 'initials' },
  ...changes,
});

/** The archive with an interview of Ana that she has not sent yet: one recording of ten minutes. */
export async function recordingArchive(world?: World) {
  const all = await archive(world);
  const { ana, database, keep, plantFile } = all;
  const tools = { ...all.tools, linkSecret: randomBytes(16).toString('hex') };
  const item = await beginItem(ana, { kind: 'audio' }, tools);
  await keep(item, TALK);
  const plantSound = async (position = 1, id = item) => {
    const file = await plantFile(id, 'arrived', position);
    await database.admin.query(
      `UPDATE archive_file SET state = 'ready', checked_at = touched_at, type = 'audio/mpeg', seconds = 600,
         wave = '\\x01' WHERE id = $1`,
      [file],
    );
    return file;
  };
  const file = await plantSound();
  const tell = (changes: Partial<InterviewWish> = {}, member = ana) =>
    keepInterview(
      member,
      item,
      { ...{ form: 'talk', story: null, chapters: [], speakers: [], muted: [] }, ...changes },
      tools,
    );
  /** What one who speaks in it says at its beginning. */
  const agree = (speaker: string, changes: Partial<RecordingWish> = {}) =>
    agreeToRecording(
      ana,
      {
        ...{ item, speaker, id: randomUUID(), purpose: 'recording', textVersion: 2 },
        ...{ language: 'bg', way: 'spoken', named: null, heard: { file, from: 4, to: 31 } },
        ...changes,
      },
      tools,
    );
  return { ...all, tools, item, file, plantSound, tell, agree };
}

/** The archive with a storage in which files wait, and what a browser does to send one. */
export async function fileArchive(world?: World) {
  const all = await archive(world);
  const { ana, clock, database } = all;
  const quarantine = memoryQuarantine(clock);
  const files = memoryFiles();
  const converters = { scanner: testScanner, converters: testConverters };
  const tools = { ...all.tools, ...converters, quarantine, files };

  const draft = (kind: ItemKind = 'photo') => beginItem(ana, { kind }, tools);
  /** Begins to send a file, or goes on with it. */
  const announce = async (
    item: string,
    bytes: Uint8Array,
    { type = 'image/jpeg', member = ana }: { type?: FileType; member?: typeof ana } = {},
  ) => {
    const { fingerprint } = await fingerprintOf(asStream(bytes));
    const file = { item, type, size: bytes.length, fingerprint: fingerprint.toString('hex') };
    return beginFile(member, file, tools);
  };
  /** Sends some parts, and answers what the storage has said to each. */
  const deliver = async (file: string, bytes: Uint8Array, parts: readonly number[]) => {
    const addresses = await addressesOf(ana, { file, parts }, tools);
    return Promise.all(
      addresses.map(({ number, address }) =>
        quarantine.receive(address, bytes.subarray((number - 1) * PART_SIZE, number * PART_SIZE)),
      ),
    );
  };
  /** Sends a whole file as if nothing ever went wrong. */
  const bring = async (item: string, bytes: Uint8Array) => {
    const { id, missing } = await announce(item, bytes);
    await deliver(id, bytes, missing);
    await finishFile(ana, id, tools);
    return id;
  };
  const fileRow = async (id: string) =>
    (
      await database.admin.query<Record<string, unknown>>(
        'SELECT * FROM archive_file WHERE id = $1',
        [id],
      )
    ).rows[0];
  /** What lies in the storage under a key. */
  const stored = async (key: string) => {
    const pieces = await quarantine.read(key);
    if (!pieces) return undefined;
    const bytes: Uint8Array[] = [];
    for await (const piece of pieces) bytes.push(piece);
    return Buffer.concat(bytes);
  };
  /** Under which names we keep a file, once we have looked at it. */
  const kept = async (id: string) => {
    const names = (await files.read(keptKey(id, 'original'))) ? ['original'] : [];
    for await (const key of files.list(`copies/${id}`)) names.push(key.split('/').at(-1) ?? '');
    return names.toSorted();
  };
  return {
    ...{ ...all, quarantine, files, tools },
    ...{ draft, announce, deliver, bring, fileRow, stored, kept },
  };
}

export async function* asStream(...pieces: readonly Uint8Array[]): AsyncIterable<Uint8Array> {
  for (const piece of pieces) yield await Promise.resolve(piece);
}
