import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat } from 'node:fs/promises';
import path from 'node:path';
import { emit, holdMember, type Database, type SystemTransaction } from '@rodnapamet/db';
import { dayInBulgaria, GROWN_UP, LARGEST_FILE, wrongOfDate } from '@rodnapamet/domain';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { dayIn, type Language } from '../accounts/day.ts';
import { columnsOfDate } from '../archive/content.ts';
import { keyOf } from '../archive/files.ts';
import { fingerprintOf, type Fingerprint } from '../archive/fingerprint.ts';
import type { Clock } from '../clock.ts';
import type { FileStore } from '../files.ts';
import { fill } from '../fill.ts';
import { goneItems, goneMembers } from '../gone.ts';
import type { Quarantine } from '../quarantine.ts';
import { readChecksums, readOldRecordings, type OldRecording } from './read.ts';

export { NotTheExport } from '../old-site/export.ts';

export interface OldRecordingsTools {
  readonly database: Pick<Database, 'withSystem'>;
  /** Knows who has left us, and what was removed. */
  readonly files: Pick<FileStore, 'list'>;
  readonly quarantine: Pick<Quarantine, 'put'>;
  readonly clock: Clock;
}

/** What was taken from the old server. */
export interface TakenFromThere {
  /** Its table "videos", as phpMyAdmin exports it as JSON. */
  readonly videos: string;
  /** What "sha256sum" said of the files there. */
  readonly checksums: string;
  /** Where the files themselves lie. */
  readonly folder: string;
}

/** What becomes of a recording. Each one has exactly one of these. */
export const OUTCOMES = [
  /** It is a draft of whoever sent it, and only they see it. */
  'brought',
  /** An earlier import has brought it. */
  'already',
  /** An earlier import has brought it, and our programs have not looked at the file yet. */
  'waiting',
  /** An earlier import has brought it, and our programs could not do anything with the file. */
  'refused',
  /** An earlier import has brought it, and since then somebody has removed it. */
  'removed',
  /** Whoever sent it has left this site. */
  'left',
  /** Nobody here has the account from which it was sent. */
  'noMember',
  /** It is neither a sound nor a film that we can play, or a kind of recording that we do not know. */
  'unknown',
  /** Whoever speaks was a child. A person has to decide about it. */
  'tooYoung',
  /** The file is not in the folder. */
  'noFile',
  /** It is larger than what we take from anybody. */
  'tooLarge',
  /** It is not the file that lay on the old server, or the list does not say. */
  'changed',
] as const;
export type Outcome = (typeof OUTCOMES)[number];

/** What a recording that is brought does not have, so that its contributor is asked for it. */
export const MISSING = ['noPlace', 'noDay', 'noSpeaker', 'noText'] as const;
type Missing = (typeof MISSING)[number];

/** What the recordings are called on the old site, and never a name or a place. */
export type OldRecordingsReport = Readonly<Record<Missing | Outcome, readonly string[]>>;

/** How many recordings are compared with the database at once. */
const TOGETHER = 100;

const TITLES = { bg: bg.recordings, en: en.recordings };

/**
 * Brings the recordings of the old site over, each one as a draft of whoever has sent it. It can run as often as you
 * like: what is here already stays as it is. Unless it is told to write it only says what it would do.
 */
export async function bringOldRecordings(
  { videos, checksums, folder }: TakenFromThere,
  { isToWrite }: { readonly isToWrite: boolean },
  tools: OldRecordingsTools,
): Promise<OldRecordingsReport> {
  const { database, files, clock } = tools;
  const recordings = readOldRecordings(videos);
  const there = { folder, sums: readChecksums(checksums) };
  const gone = { members: await goneMembers(files), items: await goneItems(files) };
  const report = new Map<Missing | Outcome, string[]>(
    [...OUTCOMES, ...MISSING].map((key) => [key, []]),
  );
  for (let from = 0; from < recordings.length; from += TOGETHER) {
    const some = recordings.slice(from, from + TOGETHER);
    const known = await database.withSystem('Look what is known of old recordings', (tx) =>
      lookUp(tx, some, gone),
    );
    for (const recording of some) {
      const draft = await draftOf(recording, known.get(recording), there, clock.now());
      const outcome =
        typeof draft === 'object' && isToWrite
          ? await write(draft, path.join(folder, draft.file.name), tools)
          : draft;
      const isBrought = typeof outcome === 'object';
      report.get(isBrought ? 'brought' : outcome)?.push(recording.guid);
      if (isBrought) for (const key of missingIn(outcome)) report.get(key)?.push(recording.guid);
    }
  }
  return Object.fromEntries(report) as unknown as OldRecordingsReport;
}

/** What an earlier import has come to, by the state of its file. */
const OF_FILES: ReadonlyMap<string, Outcome> = new Map([
  ['arrived', 'waiting'],
  ['refused', 'refused'],
]);

interface Known {
  readonly member: { readonly id: string; readonly language: Language };
  readonly settlement: string | null;
}

/** Whose the recordings are and where they were made, or why one cannot come. It only reads. */
async function lookUp(
  tx: SystemTransaction,
  recordings: readonly OldRecording[],
  gone: Readonly<Record<'items' | 'members', ReadonlySet<string>>>,
): Promise<ReadonlyMap<OldRecording, Known | Outcome>> {
  const ids = recordings.map((recording) => recording.ids.item);
  const accountIds = recordings.flatMap(({ accountId }) => accountId ?? []);
  const items = await tx.archiveItem.findMany({
    where: { id: { in: ids } },
    select: { id: true, state: true, files: { select: { state: true }, take: 1 } },
    take: ids.length,
  });
  const accounts = await tx.oldAccount.findMany({
    where: { id: { in: accountIds } },
    select: { id: true, member: { select: { id: true, language: true } } },
    take: accountIds.length,
  });
  // Whoever left a moment ago is not on the list yet.
  const leaving = await tx.outboxEvent.findMany({
    where: { name: 'member.erased', aggregateId: { in: accountIds } },
    select: { aggregateId: true },
    distinct: ['aggregateId'],
    take: accountIds.length,
  });
  const here = new Map(items.map((item) => [item.id, item]));
  const members = new Map(accounts.map(({ id, member }) => [id, member]));
  const left = new Set([...gone.members, ...leaving.map(({ aggregateId }) => aggregateId)]);

  const known = new Map<OldRecording, Known | Outcome>();
  for (const recording of recordings) {
    const { ids, accountId } = recording;
    const item = here.get(ids.item);
    const member = members.get(accountId ?? '');
    if (gone.items.has(ids.item) || item?.state === 'removed') known.set(recording, 'removed');
    else if (item) known.set(recording, OF_FILES.get(item.files[0]?.state ?? '') ?? 'already');
    else if (!member) known.set(recording, left.has(accountId ?? '') ? 'left' : 'noMember');
    else known.set(recording, { member, settlement: await settlementOf(tx, recording) });
  }
  return known;
}

/** The place that the app's list named, if there is exactly one like it today or under an older name. */
async function settlementOf(
  tx: SystemTransaction,
  { place }: OldRecording,
): Promise<string | null> {
  if (place === null) return null;
  const { kind, name, municipality, region } = place;
  const [found, another] = await tx.settlement.findMany({
    where: {
      ...{ kind, status: { not: 'merged' } },
      area: { name: municipality, whole: { name: region } },
      // Two of the same name are told apart behind it, as in "Орешец (гара)".
      OR: [{ name }, { name: { startsWith: `${name} (` } }, { names: { some: { name } } }],
    },
    select: { id: true },
    take: 2,
  });
  return another ? null : (found?.id ?? null);
}

/** Everything that is written of a recording. */
interface Draft extends Known, Omit<OldRecording, 'day' | 'file' | 'form'> {
  readonly form: NonNullable<OldRecording['form']>;
  readonly day: string | null;
  readonly file: NonNullable<OldRecording['file']> & Fingerprint;
}

/** A recording that can come, or why it cannot. */
async function draftOf(
  { form, file, day, ...recording }: OldRecording,
  known: Known | Outcome | undefined,
  { folder, sums }: { readonly folder: string; readonly sums: ReadonlyMap<string, string> },
  now: Date,
): Promise<Draft | Outcome> {
  if (known === undefined || typeof known === 'string') return known ?? 'unknown';
  if (form === null || file === null) return 'unknown';
  if (recording.age !== null && recording.age < GROWN_UP) return 'tooYoung';
  const where = path.join(folder, file.name);
  // A link could lead anywhere.
  const size = await lstat(where).then(
    (found) => (found.isFile() ? found.size : 0),
    () => 0,
  );
  if (size === 0) return 'noFile';
  if (size > LARGEST_FILE.sound) return 'tooLarge';
  const { sum, ...fingerprint } = await sumsOf(where);
  if (sum !== sums.get(file.name)) return 'changed';
  const isRight = day !== null && wrongOfDate(dateOf(day), dayInBulgaria(now)) === undefined;
  return {
    ...{ ...recording, ...known, form },
    ...{ day: isRight ? day : null, file: { ...file, ...fingerprint } },
  };
}

/** After 1916 there is only one calendar in Bulgaria. */
const dateOf = (day: string) => ({ edtf: day, calendar: 'gregorian' }) as const;

/** What the old server said of the file, and by what we recognise it ourselves. It is read only once. */
async function sumsOf(where: string): Promise<Fingerprint & { readonly sum: string }> {
  const whole = createHash('sha256');
  const file = createReadStream(where) as AsyncIterable<Buffer>;
  const fingerprint = await fingerprintOf(
    (async function* () {
      for await (const piece of file) {
        whole.update(piece);
        yield piece;
      }
    })(),
  );
  return { ...fingerprint, sum: whole.digest('hex') };
}

/**
 * Puts the file where those lie that members send, and writes the draft. From there on our programs look at it like
 * at any other file. Without the draft the next cleaning takes the file away again.
 */
async function write(
  draft: Draft,
  where: string,
  { database, quarantine, clock }: OldRecordingsTools,
): Promise<Draft | Outcome> {
  const { ids, member, settlement, form, file, day } = draft;
  await quarantine.put(keyOf(ids.file), { type: file.type, path: where });
  return database.withSystem('Bring a recording of the old site over', async (tx) => {
    if (!(await holdMember(tx, member))) return 'left';
    const now = clock.now();
    const whose = { itemId: ids.item, memberId: member.id };
    const date = columnsOfDate({
      dated: day === null ? null : dayIn(member.language, new Date(day)),
      date: day === null ? null : dateOf(day),
    });
    // Who holds it, by what right it is here and whether it shows living people is for its contributor to say.
    const { count } = await tx.archiveItem.createMany({
      data: {
        ...{ id: ids.item, memberId: member.id, begunAt: now, changedAt: now },
        ...{ kind: 'audio', title: titleOf(draft), description: draft.description, language: 'bg' },
        ...{ interview: form, story: form === 'story' ? 'other' : null },
        ...{ ...date, calendarBy: date.calendar === null ? null : member.id },
      },
      skipDuplicates: true,
    });
    // Somebody else brings the same ones at this moment.
    if (count === 0) return 'waiting';
    if (settlement !== null) await tx.itemSettlement.createMany({ data: { ...whose, settlement } });
    const mention = { ...whose, declared: 'unknown', declaredBy: member.id } as const;
    if (draft.maker !== null)
      await tx.personMention.createMany({
        data: { ...mention, id: ids.maker, role: 'made', name: draft.maker },
      });
    if (draft.speaker !== null) {
      await tx.personMention.createMany({
        data: { ...mention, id: ids.speaker, role: 'speaks', name: draft.speaker },
      });
      await tx.speaker.createMany({
        data: {
          ...{ ...whose, id: ids.speaker, position: 1, age: draft.age },
          ...{ relation: 'other', shownAs: 'initials' },
        },
      });
    }
    await tx.archiveFile.createMany({
      data: {
        ...{ ...whose, id: ids.file, position: 1, state: 'arrived' },
        ...{ type: file.type, size: file.size, fingerprint: file.fingerprint },
        ...{ begunAt: now, touchedAt: now, arrivedAt: now, broughtAt: now },
      },
    });
    await emit(tx, { name: 'archive_file.arrived', about: ids.file });
    return draft;
  });
}

/** A draft has no name of its own on the old site. That of who speaks stays out, because titles are for everybody. */
function titleOf({ form, place, member }: Draft): string {
  const { [form]: title, from } = TITLES[member.language];
  return place === null ? title : fill(from, { title, place: place.written });
}

function missingIn({ settlement, day, speaker, isTextLeftOut }: Draft): Missing[] {
  return [
    ...(settlement === null ? (['noPlace'] as const) : []),
    ...(day === null ? (['noDay'] as const) : []),
    ...(speaker === null ? (['noSpeaker'] as const) : []),
    ...(isTextLeftOut ? (['noText'] as const) : []),
  ];
}
