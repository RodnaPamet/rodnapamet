import { randomUUID } from 'node:crypto';
import { Refusal } from '@rodnapamet/contracts';
import { emit, holdStorage, publishedItemWith, type ViewerTransaction } from '@rodnapamet/db';
import {
  FILES_OF,
  missingParts,
  partsOf,
  wrongOfFile,
  type FileFault,
  type FileState,
  type FileType,
  type Member,
  type Part,
} from '@rodnapamet/domain';
import { allowancesOf } from '../allowances.ts';
import { INCOMING, type ArrivedPart, type Quarantine } from '../quarantine.ts';
import { whyNot } from './move.ts';
import type { ArchiveTools } from './own.ts';

export interface FileTools extends ArchiveTools {
  readonly quarantine: Quarantine;
}

/** What the browser tells of a file before it sends anything. The name of the file stays there. */
export interface NewFile {
  readonly item: string;
  readonly type: FileType;
  readonly size: number;
  /** See fingerprintOf(), in hexadecimal digits. */
  readonly fingerprint: string;
}

export interface FileOnItsWay {
  readonly id: string;
  readonly state: FileState;
  /** The numbers of the parts that we still wait for. */
  readonly missing: readonly number[];
  /** Why we could not take it. Only a refused file has one. */
  readonly fault?: FileFault;
}

export interface PartAddress {
  readonly number: number;
  readonly address: string;
}

const GIBIBYTE = 1024 ** 3;
const WAITING = {
  ...{ id: true, type: true, size: true, state: true, fault: true, upload: true },
} as const;

interface Waiting {
  readonly id: string;
  readonly type: string;
  readonly size: number;
  readonly state: FileState;
  readonly fault: FileFault | null;
  readonly upload: string | null;
}

/** Where a file lies until our programs have looked at it. The address leads neither to a person nor to a name. */
export const keyOf = (id: string): string => `${INCOMING}/${id}`;

const numbersOf = (parts: readonly Part[]) => parts.map(({ number }) => number);

const refused = (field: string) => new Refusal('bad_request', { fields: [`body.${field}`] });

/** What we tell of a file for which nobody waits any more. */
const arrivedAs = ({ id, state, fault }: Waiting): FileOnItsWay => ({
  ...{ id, state, missing: [] },
  ...(fault && { fault }),
});

async function findFile(tx: ViewerTransaction, id: string): Promise<Waiting> {
  const file = await tx.archiveFile.findUnique({ where: { id }, select: WAITING });
  if (!file) throw new Refusal('not_found');
  return file;
}

/** The parts that have arrived, "whole" if they are one file already, or nothing if nobody waits for them. */
async function lookFor(
  { id, size, upload }: Waiting,
  quarantine: Quarantine,
): Promise<readonly ArrivedPart[] | 'whole' | undefined> {
  if (upload === null) return undefined;
  const key = keyOf(id);
  const parts = await quarantine.parts({ key, id: upload });
  return parts ?? ((await quarantine.size(key)) === size ? 'whole' : undefined);
}

/** Tells what is missing of a file, and has the storage wait for it if it does not. */
async function waitFor(member: Member, file: Waiting, tools: FileTools): Promise<FileOnItsWay> {
  const { id, state, size, type } = file;
  if (state !== 'awaited') return arrivedAs(file);
  const found = await lookFor(file, tools.quarantine);
  if (found)
    return { id, state, missing: numbersOf(found === 'whole' ? [] : missingParts(size, found)) };

  const upload = await tools.quarantine.begin(keyOf(id), type);
  const { count } = await tools.database.withViewer(member, (tx) =>
    tx.archiveFile.updateMany({
      where: { id, state: 'awaited', upload: file.upload },
      data: { upload },
    }),
  );
  if (count === 1) return { id, state, missing: numbersOf(partsOf(size)) };
  // Somebody was quicker, perhaps the same person in a second window. Then theirs counts.
  await tools.quarantine.giveUp({ key: keyOf(id), id: upload });
  return waitFor(member, await tools.database.withViewer(member, (tx) => findFile(tx, id)), tools);
}

/**
 * The item that has this very file already: another one of the same member, or one that everybody can see. That
 * somebody else has sent the same file, and that we have not published it, is nobody's business.
 */
async function findDouble(
  tx: ViewerTransaction,
  { id: memberId }: Member,
  file: { readonly fingerprint: Uint8Array<ArrayBuffer>; readonly size: number },
): Promise<string | undefined> {
  const own = await tx.archiveFile.findFirst({
    where: { ...file, memberId, state: { not: 'refused' } },
    select: { itemId: true },
  });
  return own?.itemId ?? publishedItemWith(tx, file.fingerprint);
}

/**
 * Announces a file of a draft. Whoever announces the same one again, a minute or a week later, hears what is
 * still missing of it. So a browser has to remember nothing.
 */
export async function beginFile(
  member: Member,
  { item: itemId, type, size, fingerprint: digits }: NewFile,
  tools: FileTools,
): Promise<FileOnItsWay> {
  const now = tools.clock.now();
  const fingerprint = Buffer.from(digits, 'hex');
  const file = await tools.database.withViewer(member, async (tx) => {
    // Whoever adds another file to the same item waits here.
    const { count } = await tx.archiveItem.updateMany({
      where: { id: itemId, state: 'draft' },
      data: { changedAt: now },
    });
    const item = await tx.archiveItem.findUnique({ where: { id: itemId }, select: { kind: true } });
    if (count === 0 || !item) throw await whyNot(tx, { id: itemId });
    const wrong = wrongOfFile(item.kind, { type, size });
    if (wrong) throw refused(wrong);

    const known = { itemId, fingerprint, size, state: { not: 'refused' } } as const;
    await tx.archiveFile.updateMany({
      where: { ...known, state: 'awaited' },
      data: { touchedAt: now },
    });
    const there = await tx.archiveFile.findFirst({ where: known, select: WAITING });
    if (there) return there;
    // One that did not arrive as it was announced makes place for the next attempt.
    await tx.archiveFile.deleteMany({ where: { itemId, fingerprint } });

    const last = await tx.archiveFile.aggregate({
      where: { itemId },
      _count: true,
      _max: { position: true },
    });
    if (last._count >= FILES_OF[item.kind].most) throw refused('files');
    const { gigabytes } = await allowancesOf(tx, member.id, now);
    // From here on nobody else brings files for the same member.
    const kept = await holdStorage(tx, member.id);
    const duplicateOf = await findDouble(tx, member, { fingerprint, size });
    if (duplicateOf) throw new Refusal('conflict', { duplicateOf });
    if (kept + size > gigabytes * GIBIBYTE) throw refused('allowance');
    const id = randomUUID();
    const position = (last._max.position ?? 0) + 1;
    await tx.archiveFile.createMany({
      data: {
        ...{ id, itemId, memberId: member.id, position, type, size, fingerprint },
        ...{ begunAt: now, touchedAt: now },
      },
    });
    return { id, type, size, state: 'awaited' as const, fault: null, upload: null };
  });
  return waitFor(member, file, tools);
}

/** Addresses to which the browser sends some parts, straight to the storage. They work for an hour. */
export async function addressesOf(
  member: Member,
  { file: id, parts: wanted }: { readonly file: string; readonly parts: readonly number[] },
  { database, clock, quarantine }: FileTools,
): Promise<readonly PartAddress[]> {
  const file = await database.withViewer(member, async (tx) => {
    await tx.archiveFile.updateMany({
      where: { id, state: 'awaited' },
      data: { touchedAt: clock.now() },
    });
    return findFile(tx, id);
  });
  const upload = file.state === 'awaited' ? file.upload : null;
  if (upload === null) throw new Refusal('conflict');
  const parts = partsOf(file.size).filter(({ number }) => wanted.includes(number));
  if (parts.length !== wanted.length) throw refused('parts');
  return Promise.all(
    parts.map(async (part) => ({
      number: part.number,
      address: await quarantine.address({ key: keyOf(id), id: upload }, part),
    })),
  );
}

/**
 * The browser says that it has sent everything. We ask the storage, not the browser. What is missing is told
 * once more. It may be asked twice, and something may break between any two lines.
 */
export async function finishFile(
  member: Member,
  id: string,
  tools: FileTools,
): Promise<FileOnItsWay> {
  const { database, clock, quarantine } = tools;
  const file = await database.withViewer(member, (tx) => findFile(tx, id));
  const there = await waitFor(member, file, tools);
  if (there.state !== 'awaited' || there.missing.length > 0) return there;

  const found = await lookFor(file, quarantine);
  // Somebody has begun it anew in this moment.
  if (!found || file.upload === null) throw new Refusal('conflict');
  if (found !== 'whole') await quarantine.finish({ key: keyOf(id), id: file.upload }, found);
  return database.withViewer(member, async (tx) => {
    const now = clock.now();
    const { count } = await tx.archiveFile.updateMany({
      where: { id, state: 'awaited' },
      data: { state: 'arrived', touchedAt: now, arrivedAt: now },
    });
    if (count === 1) await emit(tx, { name: 'archive_file.arrived', about: id });
    return arrivedAs(await findFile(tx, id));
  });
}

/** Takes a file out of a draft. The file itself goes with the next cleaning, see tidyArchive(). */
export const removeFile = (
  member: Member,
  id: string,
  { database }: Pick<ArchiveTools, 'database'>,
): Promise<void> =>
  database.withViewer(member, async (tx) => {
    const { count } = await tx.archiveFile.deleteMany({ where: { id } });
    if (count > 0) return;
    await findFile(tx, id);
    throw new Refusal('conflict');
  });
