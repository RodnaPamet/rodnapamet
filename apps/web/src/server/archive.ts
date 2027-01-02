import { Refusal, type AnnouncedFile } from '@rodnapamet/contracts';
import * as archive from '@rodnapamet/core/archive';
import { systemClock } from '@rodnapamet/core/clock';
import type { Links } from '@rodnapamet/core/links';
import { s3Links } from '@rodnapamet/core/links/s3';
import type { Quarantine } from '@rodnapamet/core/quarantine';
import { s3Quarantine } from '@rodnapamet/core/quarantine/s3';
import type { ItemKind, Member, Viewer } from '@rodnapamet/domain';
import { openedDatabase } from './database.ts';
import { once } from './once.ts';
import { settings } from './settings.ts';
import { coveredAt, speakersOf, withDecidedAt, withGivenAt } from './told.ts';

/** Nothing here reads a file. They go straight from the browser to the storage. */
const quarantine = once((): Quarantine => {
  const { uploads } = settings();
  if (!uploads) throw new Refusal('unavailable');
  return s3Quarantine(uploads);
});

const tools = () => ({
  database: openedDatabase(),
  clock: systemClock,
  quarantine: quarantine(),
});

export const announceFile = (member: Member, item: string, file: AnnouncedFile) =>
  archive.beginFile(member, { item, ...file }, tools());

export const askForAddresses = (member: Member, file: string, parts: readonly number[]) =>
  archive.addressesOf(member, { file, parts }, tools());

export const fileHasArrived = (member: Member, id: string) =>
  archive.finishFile(member, id, tools());

export const links = once((): Links => {
  const { downloads } = settings();
  if (!downloads) throw new Refusal('unavailable');
  return s3Links(downloads);
});

export const wayTo = (viewer: Viewer, part: archive.ShownPart) =>
  archive.linkTo(viewer, part, { database: openedDatabase(), clock: systemClock, links: links() });

/** What a member tells of their items works without any storage, and so does what everybody can read of them. */
const papers = () => ({ database: openedDatabase(), clock: systemClock });

export const wayToPage = (page: Parameters<typeof archive.wayToPage>[0]) =>
  archive.wayToPage(page, { ...papers(), links: links() });

export const wayToSound = (part: archive.PartOfRecording) =>
  archive.wayToSound(part, { ...papers(), links: links() });

export const textOnPage = (page: archive.PageOfItem) => archive.textOnPage(page, openedDatabase());
export const pagesWith = (asked: archive.PagesAsked) => archive.pagesWith(asked, openedDatabase());

export const openPublicItem = (id: string) => archive.openPublicItem(id, papers());
export const openWithPages = (id: string) => archive.openWithPages(id, papers());

export const whetherPublic = (id: string) => archive.whetherPublic(id, openedDatabase());

export const beginItem = async (
  member: Member,
  start: { readonly kind: ItemKind; readonly settlement?: string | undefined },
) => ({
  id: await archive.beginItem(member, start, papers()),
});

export const sumUpOwnItems = (member: Member) => archive.sumUpOwnItems(member, papers());

export const listOwnItems = async (member: Member, asked: archive.OwnItemsAsked) => {
  const { items, next } = await archive.listOwnItems(member, asked, papers());
  const lines = items.map((item) => ({ ...item, changedAt: item.changedAt.toISOString() }));
  return { items: lines, next };
};

export const listTakedowns = async (member: Member) => {
  const found = await archive.listTakedowns(member, { database: openedDatabase() });
  const takedowns = found.map((takedown) => ({
    ...takedown,
    sentAt: takedown.sentAt.toISOString(),
    takenDownAt: takedown.takenDownAt.toISOString(),
    removedAt: takedown.removedAt?.toISOString() ?? null,
  }));
  return { takedowns };
};

export const openOwnItem = async (member: Member, id: string) => {
  const item = await archive.openOwnItem(member, id, papers());
  return {
    ...item,
    interview: item.interview && {
      ...item.interview,
      hasProgram: settings().isHeard,
      speakers: speakersOf(item.interview),
    },
    consents: item.consents.map(withGivenAt),
    givers: item.givers.map(withGivenAt),
    decision: item.decision && withDecidedAt(item.decision),
    covered: coveredAt(item.covered),
    changedAt: item.changedAt.toISOString(),
  };
};

export const keepDraft = (member: Member, id: string, draft: archive.ItemDraft) =>
  archive.keepDraft(member, id, draft, papers());

export const keepInterview = (member: Member, id: string, interview: archive.InterviewWish) =>
  archive.keepInterview(member, id, interview, papers());
export const openTranscript = (member: Member, of: archive.FileOfItem) =>
  archive.openTranscript(member, of, papers());
export const keepTranscript = (member: Member, of: archive.FileOfItem, text: string) =>
  archive.keepTranscript(member, of, text, papers());

export async function askToHear(member: Member, of: archive.FileOfItem): Promise<void> {
  if (!settings().isHeard) throw new Refusal('unavailable');
  await archive.askToHear(member, of, papers());
}
export const stopHearing = (member: Member, of: archive.FileOfItem) =>
  archive.stopHearing(member, of, papers());

export const orderFiles = (member: Member, id: string, files: readonly string[]) =>
  archive.orderFiles(member, id, files, papers());

export const sendItem = (member: Member, id: string) => archive.sendItem(member, id, papers());

export const takeItemBack = (member: Member, id: string) =>
  archive.takeItemBack(member, id, papers());

export const removeItem = (member: Member, id: string) =>
  archive.removeOwnItem(member, id, papers());

/** Works without the storage too. */
export const removeFile = (member: Member, id: string) =>
  archive.removeFile(member, id, { database: openedDatabase() });
