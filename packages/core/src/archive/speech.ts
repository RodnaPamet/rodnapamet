import { Refusal } from '@rodnapamet/contracts';
import { lockTexts, type SystemTransaction, type ViewerTransaction } from '@rodnapamet/db';
import {
  FILES_OF,
  momentsFrom,
  MOST_PAGES,
  pagesOfSpeech,
  spokenWords,
  withoutMuted,
  wrongOfSpeech,
  type Member,
} from '@rodnapamet/domain';
import { rewriteText, textNow } from '../texts/page.ts';
import { holdDraft } from './move.ts';
import type { ArchiveTools } from './own.ts';
import { refusal } from './refusal.ts';

/** One of the files of an item. */
export interface FileOfItem {
  readonly item: string;
  readonly file: string;
}

/** What has been written down of a recording, by its contributor or by a program that they have asked. */
export interface Transcript {
  readonly text: string | null;
  /** To how many seconds the program has listened. Nothing if they have not asked it. */
  readonly heardUntil: number | null;
}

/** What has been written down of a recording of a member. */
export const openTranscript = (
  member: Member,
  { item: itemId, file: id }: FileOfItem,
  { database }: Pick<ArchiveTools, 'database'>,
): Promise<Transcript> =>
  database.withViewer(member, async (tx) => {
    const file = await tx.archiveFile.findFirst({
      where: { id, itemId, memberId: member.id },
      select: { transcript: true, heardUntil: true },
    });
    if (!file) throw new Refusal('not_found');
    return { text: file.transcript, heardUntil: file.heardUntil };
  });

/** The files of a recording of which something has been written down, or is being written down by a program. */
export async function filesWithSpeech(
  tx: Pick<ViewerTransaction, 'archiveFile'>,
  itemId: string,
): Promise<string[]> {
  const files = await tx.archiveFile.findMany({
    where: { itemId, OR: [{ transcript: { not: null } }, { heardUntil: { not: null } }] },
    orderBy: { position: 'asc' },
    select: { id: true },
    take: FILES_OF.audio.most,
  });
  return files.map(({ id }) => id);
}

/**
 * Keeps what the contributor writes down of a recording while it is a draft. Without a letter in it there is none. A
 * program that was writing it stops, and it counts as written by the program only if there was something of it.
 */
export const keepTranscript = (
  member: Member,
  { item: itemId, file: id }: FileOfItem,
  text: string,
  { database, clock }: ArchiveTools,
): Promise<void> =>
  database.withViewer(member, async (tx) => {
    await holdDraft(tx, { id: itemId, kind: { in: ['audio'] } }, clock.now());
    const file = await tx.archiveFile.findFirst({
      where: { id, itemId },
      select: { seconds: true, transcript: true, heardUntil: true },
    });
    if (!file) throw new Refusal('not_found');
    // Until somebody has looked at the file we do not know whether there is anything to hear in it.
    if (text !== '' && (file.seconds === null || wrongOfSpeech(text, file.seconds)))
      throw refusal(['text']);
    const isOfProgram = text !== '' && file.transcript !== null && file.heardUntil !== null;
    await tx.archiveFile.updateMany({
      where: { id },
      data: { transcript: text || null, heardUntil: isOfProgram ? file.seconds : null },
    });
  });

/** A recording, and what nobody shall hear of it. */
interface Sound {
  readonly id: string;
  readonly seconds: number | null;
  readonly muted: readonly number[];
}

/**
 * Makes what the contributor has written down the text of a recording that is sent, without what is said while it is
 * silent. Each ten minutes get a page, also those without a word, so that somebody else can write there later. Whoever
 * takes back a published item and changes nothing in the words of it, keeps what others have corrected in the meantime.
 */
export async function writeDownSpeech(
  tx: SystemTransaction,
  files: readonly (Sound & { readonly transcript: string | null })[],
): Promise<void> {
  for (const { id, seconds, muted, transcript } of files) {
    const spoken = pagesOfSpeech(transcript ?? '', seconds ?? 0);
    const pages = withoutMuted(spoken, momentsFrom(muted));
    const before = await firstPagesOf(tx, id);
    const isTheSame =
      before.length === pages.length && before.every((text, at) => text === pages[at]);
    if (!isTheSame) await writeAnew(tx, id, pages);
  }
}

/**
 * Takes out of the text of a recording what is said while it is silent, also out of all that has ever stood there: its
 * history goes, and so do corrections that wait, because nobody knows what is in them. What people have corrected in
 * the rest stays, and so does the word of whoever has compared it with the recording.
 */
export async function muteSpeech(
  tx: SystemTransaction,
  { id, muted }: Omit<Sound, 'seconds'>,
  now: Date,
): Promise<void> {
  await lockTexts(tx, id);
  const moments = momentsFrom(muted);
  const first = withoutMuted(await firstPagesOf(tx, id), moments);
  if (first.length === 0) return;
  const latest = [];
  for (const place of first.keys()) latest.push(await textNow(tx, { file: id, page: place + 1 }));
  const bodies = withoutMuted(
    latest.map((text) => text?.body ?? ''),
    moments,
  );
  await writeAnew(tx, id, first);
  for (const [place, body] of first.entries()) {
    const next = { body: bodies[place] ?? '', isChecked: latest[place]?.isChecked === true, now };
    await rewriteText(
      tx,
      { file: id, page: place + 1 },
      { number: 1, body, isChecked: false },
      next,
    );
  }
}

/** What stood on each page of a file before anybody corrected it. */
const firstPagesOf = async (tx: SystemTransaction, fileId: string): Promise<readonly string[]> =>
  (
    await tx.archiveText.findMany({
      where: { fileId },
      select: { body: true },
      orderBy: { page: 'asc' },
      take: MOST_PAGES,
    })
  ).map(({ body }) => body);

/** Whatever has stood there goes, with its history. */
async function writeAnew(
  tx: SystemTransaction,
  fileId: string,
  pages: readonly string[],
): Promise<void> {
  await tx.archiveText.deleteMany({ where: { fileId } });
  await tx.archiveText.createMany({
    data: pages.map((body, place) => ({
      ...{ fileId, page: place + 1, body, hidesNumber: false },
      words: spokenWords(body, place + 1, pages.length),
    })),
  });
}
