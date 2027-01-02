import {
  eraseMember,
  holdMember,
  type Database,
  type EventData,
  type TakenBack,
} from '@rodnapamet/db';
import { z } from 'zod';
import type { Clock } from './clock.ts';
import { endConsent } from './consent/end.ts';
import { moveItem } from './archive/move.ts';
import { FileExists, type FileStore } from './files.ts';
import { seal } from './reviews/seal.ts';

/*
 * Who has left us, which consents have ended and which items were removed, kept beside the files and not in the
 * database. A backup of the database brings back what was deleted after it was made. With these lists it goes again
 * before anybody sees it. They hold ids and times, and nothing that tells who somebody was.
 */

const MEMBERS = 'gone/members';
const CONSENTS = 'gone/consents';
const ITEMS = 'gone/items';
/** In the place of what one of us wrote, which is gone with the newer database. */
const BACK = 'Sealed before, and sealed again after an older copy of the database has come back.';
/** How many entries are compared with the database at once. */
const TOGETHER = 500;

export interface GoneTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly files: FileStore;
  readonly clock: Clock;
}

const at = z.iso.datetime().transform((moment) => new Date(moment));
/** Whether what everybody sees has stayed without them. */
const LEFT = z.strictObject({ at, itemsStay: z.literal(true).optional() });
const WITHDRAWN = z.discriminatedUnion('way', [
  z.strictObject({ at, way: z.enum(['account', 'code', 'leaving', 'gone']) }),
  z.strictObject({ at, way: z.literal('telephone'), takenBy: z.uuid() }),
]);

/** Who of us has sealed it, if it was not only removed. */
const REMOVED = z.strictObject({ at, sealedBy: z.uuid().optional() });

/** Writes down that a member is gone, and whether their public items have stayed. */
export const noteErased = (
  id: string,
  { itemsTo }: EventData,
  { files, clock }: GoneTools,
): Promise<void> =>
  write(files, `${MEMBERS}/${id}`, {
    at: clock.now().toISOString(),
    ...(itemsTo !== undefined && { itemsStay: true }),
  });

/** The ids of everybody who was written down as gone. */
export async function goneMembers(files: Pick<FileStore, 'list'>): Promise<ReadonlySet<string>> {
  const gone = new Set<string>();
  for await (const ids of idsIn(files, MEMBERS)) for (const id of ids) gone.add(id);
  return gone;
}

/** The ids of everything that was written down as removed. */
export async function goneItems(files: Pick<FileStore, 'list'>): Promise<ReadonlySet<string>> {
  const gone = new Set<string>();
  for await (const ids of idsIn(files, ITEMS)) for (const id of ids) gone.add(id);
  return gone;
}

/** Writes down that a consent has ended, and how. */
export async function noteWithdrawn(id: string, { database, files }: GoneTools): Promise<void> {
  const found = await database.withSystem('Read how a consent has ended', (tx) =>
    tx.consentWithdrawal.findUnique({ where: { consentId: id } }),
  );
  // Years later the proof of the consent is gone, and there is nothing left to take back.
  if (!found) return;
  const { withdrawnAt, way, takenBy } = found;
  const entry = { at: withdrawnAt.toISOString(), way, ...(takenBy !== null && { takenBy }) };
  await write(files, `${CONSENTS}/${id}`, entry);
}

/** Writes down that an item was removed, and whether it is kept for the police. */
export async function noteRemoved(
  id: string,
  { database, files, clock }: GoneTools,
): Promise<void> {
  const seal = await database.withSystem('Read whether a removed item was sealed', (tx) =>
    tx.itemSeal.findUnique({ where: { itemId: id }, select: { sealedBy: true } }),
  );
  await write(files, `${ITEMS}/${id}`, { at: clock.now().toISOString(), ...seal });
}

/** The first entry stays: the same news may arrive twice. */
async function write(files: FileStore, key: string, entry: object): Promise<void> {
  const bytes = new TextEncoder().encode(JSON.stringify(entry));
  try {
    await files.put(key, { bytes, type: 'application/json' });
  } catch (error) {
    if (!(error instanceof FileExists)) throw error;
  }
}

/**
 * Deletes again whoever has left us, removes again what was removed, and ends the consents that had ended, after an
 * older copy of the database has come back. What was sealed comes first, or its files would go with their member, and
 * the consents come before the members, because they know when and how they ended. Doing it twice changes nothing more.
 */
export async function forgetAgain(tools: GoneTools) {
  return {
    items: await removeAgain(tools),
    consents: await endAgain(tools),
    members: await eraseAgain(tools),
  };
}

async function removeAgain({ database, files, clock }: GoneTools): Promise<number> {
  let removed = 0;
  for await (const ids of idsIn(files, ITEMS)) {
    const back = await database.withSystem('Look which removed items are back', (tx) =>
      tx.archiveItem.findMany({
        where: { id: { in: ids }, state: { not: 'removed' } },
        select: { id: true },
        take: TOGETHER,
      }),
    );
    for (const { id } of back) {
      const { sealedBy } = REMOVED.parse(await read(files, `${ITEMS}/${id}`));
      const now = clock.now();
      await database.withSystem('Remove an item that has come back', (tx) =>
        sealedBy
          ? seal(tx, { id, by: sealedBy, explanation: BACK, now })
          : moveItem(tx, 'server', { id, to: 'removed', now }),
      );
      removed += 1;
    }
  }
  return removed;
}

async function endAgain({ database, files }: GoneTools): Promise<number> {
  let ended = 0;
  for await (const ids of idsIn(files, CONSENTS)) {
    const standing = await database.withSystem('Look which ended consents are back', (tx) =>
      tx.consent.findMany({
        where: { id: { in: ids }, withdrawal: null },
        select: { id: true },
        take: TOGETHER,
      }),
    );
    for (const { id: consentId } of standing) {
      const entry = WITHDRAWN.parse(await read(files, `${CONSENTS}/${consentId}`));
      const what: TakenBack = { consentId, ...entry };
      ended += await database.withSystem('End a consent that has come back', (tx) =>
        endConsent(tx, what),
      );
    }
  }
  return ended;
}

async function eraseAgain({ database, files, clock }: GoneTools): Promise<number> {
  let erased = 0;
  for await (const ids of idsIn(files, MEMBERS)) {
    const back = await database.withSystem('Look who is back though they have left us', (tx) =>
      tx.member.findMany({ where: { id: { in: ids } }, select: { id: true }, take: TOGETHER }),
    );
    for (const { id } of back) {
      const { itemsStay = false } = LEFT.parse(await read(files, `${MEMBERS}/${id}`));
      erased += await database.withSystem('Delete a member who has come back', async (tx) => {
        const now = clock.now();
        const member = await holdMember(tx, { id });
        if (!member) return 0;
        // The copy may be from before they asked, and nobody is deleted who has not.
        await tx.departure.createMany({ data: { memberId: id, dueAt: now }, skipDuplicates: true });
        await tx.departure.updateMany({ where: { memberId: id }, data: { itemsStay } });
        await eraseMember(tx, member, now);
        return 1;
      });
    }
  }
  return erased;
}

async function read(files: FileStore, key: string): Promise<unknown> {
  const file = await files.read(key);
  return JSON.parse(new TextDecoder().decode(file?.bytes));
}

/** The ids in a list, some hundred at a time. */
async function* idsIn(files: Pick<FileStore, 'list'>, folder: string): AsyncGenerator<string[]> {
  let ids: string[] = [];
  for await (const key of files.list(folder)) {
    ids.push(key.slice(folder.length + 1));
    if (ids.length === TOGETHER) {
      yield ids;
      ids = [];
    }
  }
  if (ids.length > 0) yield ids;
}
