import { randomUUID } from 'node:crypto';
import { ITEMS_AT_ONCE, Refusal, type PlaceOfPage } from '@rodnapamet/contracts';
import { emit, holdGiver, type Database, type ViewerTransaction } from '@rodnapamet/db';
import {
  areFilesOf,
  dayInBulgaria,
  FILES_OF,
  MOST_DRAFTS,
  MOST_MENTIONS,
  MOST_SETTLEMENTS,
  redactMentions,
  showsPeopleOfToday,
  wrongOfDate,
  wrongOfItem,
  wrongOfYears,
  type Day,
  type ItemFacts,
  type ItemKind,
  type Member,
  type Mention,
  type ShownMention,
} from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import { firstOf, PLACE, placeOf } from '../corrections/page.ts';
import { consentsTo, type PictureConsent } from './agreed.ts';
import {
  columnsOf,
  columnsOfPosition,
  contentOf,
  mentionsOf,
  type ItemContent,
} from './content.ts';
import { giversFor, hasGiven, isStoodBehind, type Giver } from './givers.ts';
import { endHearing } from './hear.ts';
import { isLeftOut, keepHidden, type HiddenInFile } from './hide.ts';
import { asOwnInterview, interviewOf, missingIn, type OwnInterview } from './interview.ts';
import { holdDraft, moveItem, whyNot, type ItemTables } from './move.ts';
import { firstFilesOf, ownFilesOf, type OwnFile } from './own-files.ts';
import { refusal } from './refusal.ts';
import { filesWithSpeech } from './speech.ts';

export interface ArchiveTools {
  readonly database: Pick<Database, 'withViewer'>;
  readonly clock: Clock;
}

type Told = 'bornIn' | 'declared' | 'diedIn' | 'name';

/** Somebody whom the contributor names. Without a number it is somebody new. */
export interface MentionWish extends Pick<Mention, Told | 'position' | 'role'> {
  readonly id?: string;
}

/** All that the contributor tells of an item. What is missing here is deleted. */
export interface ItemDraft extends ItemFacts {
  readonly mentions: readonly MentionWish[];
  /**
   * What nobody else shall see in the pictures. If this is missing, all of it stays hidden, so that a program that does
   * not know of it shows nobody.
   */
  readonly hidden?: readonly HiddenInFile[] | undefined;
  /** Whoever has given it to the contributor, see givers.ts. If this is missing, it stays as it is. */
  readonly giver?: string | null | undefined;
}

export interface OwnItem extends Omit<ItemContent, 'mentions' | 'when'> {
  /** Whoever speaks in a recording is in the interview. */
  readonly mentions: readonly ShownMention[];
  /** The settlements of the facts, with what people call them. */
  readonly places: readonly PlaceOfPage[];
  readonly files: readonly OwnFile[];
  /** Who has agreed to be seen, if it is a photograph. */
  readonly consents: readonly PictureConsent[];
  /** Whom the contributor can name as the one who has given it. If its giver is not here, they agree no more. */
  readonly givers: readonly Giver[];
  /** Nothing if it is not a recording. */
  readonly interview: InterviewOnPage | null;
}

interface InterviewOnPage extends OwnInterview {
  readonly homes: readonly PlaceOfPage[];
  /** The files of which the contributor has written down what is said. */
  readonly written: readonly string[];
}

/** One line of the list of a member's items. */
export interface OwnItemLine extends Pick<ItemFacts, 'kind' | 'title'> {
  readonly id: string;
  readonly state: OwnItem['state'];
  readonly changedAt: Date;
  /** The file that stands for the item. */
  readonly first: OwnFile | null;
}

/** Begins an item with nothing but its kind, and perhaps its place. Answers with its number. */
export const beginItem = (
  member: Member,
  { kind, settlement }: { readonly kind: ItemKind; readonly settlement?: string | undefined },
  { database, clock }: ArchiveTools,
): Promise<string> =>
  database.withViewer(member, async (tx) => {
    const [id, now] = [randomUUID(), clock.now()];
    const begun = await tx.archiveItem.count({ where: { memberId: member.id, state: 'draft' } });
    if (begun >= MOST_DRAFTS) throw new Refusal('rate_limited');
    const settlements = settlement === undefined ? [] : [settlement];
    if (!(await areThere(tx, settlements))) throw refusal(['settlement']);
    await tx.archiveItem.createMany({
      data: { id, memberId: member.id, kind, begunAt: now, changedAt: now },
    });
    await keepSettlements(tx, member, id, settlements);
    return id;
  });

/** What a member has told of an item of theirs. */
export const openOwnItem = (
  member: Member,
  id: string,
  { database, clock }: ArchiveTools,
): Promise<OwnItem> =>
  database.withViewer(member, async (tx) => {
    const item = await contentOf(tx, { id, memberId: member.id });
    if (!item) throw new Refusal('not_found');
    const { when, mentions, ...rest } = item;
    const now = clock.now();
    const { kind, settlements } = item.facts;
    const interview = await interviewOf(tx, id);
    const homes = interview?.speakers.flatMap(({ home }) => home?.settlement ?? []) ?? [];
    const placesOf = async (ids: readonly string[]) => {
      const where = { id: { in: [...ids] } };
      return (await tx.settlement.findMany({ where, select: PLACE, take: ids.length })).map(
        placeOf,
      );
    };
    return {
      ...rest,
      places: await placesOf(settlements),
      files: await ownFilesOf(tx, id, FILES_OF[kind].most),
      consents: await consentsTo(tx, id),
      givers: await giversFor(tx, member, { giver: item.giver, now }),
      mentions: redactMentions(
        member,
        { contributor: member.id, when },
        mentions.filter(({ role }) => !(interview && role === 'speaks')),
        dayInBulgaria(now),
      ),
      interview: interview && {
        ...asOwnInterview(member, interview, { when, now }),
        homes: await placesOf(homes),
        written: await filesWithSpeech(tx, id),
      },
    };
  });

/** The items of a member, the last one they have changed first. */
export const listOwnItems = (
  member: Member,
  after: string | undefined,
  { database }: Pick<ArchiveTools, 'database'>,
): Promise<{ readonly items: readonly OwnItemLine[]; readonly next: string | null }> =>
  database.withViewer(member, async (tx) => {
    const found = await tx.archiveItem.findMany({
      where: { memberId: member.id, state: { not: 'removed' } },
      orderBy: [{ changedAt: 'desc' }, { id: 'desc' }],
      select: { id: true, kind: true, title: true, state: true, changedAt: true },
      take: ITEMS_AT_ONCE + 1,
      ...(after !== undefined && { cursor: { id: after }, skip: 1 }),
    });
    const { shown, next } = firstOf(found, ITEMS_AT_ONCE);
    const firsts = await firstFilesOf(
      tx,
      shown.map(({ id }) => id),
    );
    const items = shown.map((item) => ({ ...item, first: firsts.get(item.id) ?? null }));
    // The rows were read without those that are removed.
    return { items: items as readonly OwnItemLine[], next };
  });

/**
 * Keeps what the contributor has told so far. Much may still be missing, but what is there has to make
 * sense. Only a draft can be changed: whoever wants to change more takes the item back first.
 */
export const keepDraft = (
  member: Member,
  id: string,
  { mentions, hidden, giver, ...facts }: ItemDraft,
  { database, clock }: ArchiveTools,
): Promise<void> =>
  database.withViewer(member, async (tx) => {
    const now = clock.now();
    const today = dayInBulgaria(now);
    const wrong = [
      ...((await mayName(tx, member, id, { giver, now })) ? [] : ['giver']),
      ...(facts.date && wrongOfDate(facts.date, today) ? ['date'] : []),
      ...((await areThere(tx, facts.settlements)) ? [] : ['settlements']),
      ...wrongMentions(mentions, facts.kind, today),
    ];
    if (wrong.length > 0) throw refusal(wrong);
    // This also makes everybody else wait who changes the same item, until we have finished.
    await holdDraft(tx, { id }, now);
    const isAudio = facts.kind === 'audio';
    await tx.archiveItem.updateMany({
      where: { id },
      data: {
        ...columnsOf(facts),
        ...(giver !== undefined && { giver }),
        ...(!isAudio && { interview: null, story: null }),
      },
    });
    if (!isAudio) await tx.recordingChapter.deleteMany({ where: { itemId: id } });
    await keepSettlements(tx, member, id, facts.settlements);
    await keepMentions(tx, member, id, { mentions, isAudio });
    const most = FILES_OF[facts.kind].most;
    if (hidden && !(await keepHidden(tx, id, { hidden, most }))) throw refusal(['hidden']);
  });

/** Hands an item to our programs, if nothing is missing any more and all its files have arrived. */
export const sendItem = (
  member: Member,
  id: string,
  { database, clock }: ArchiveTools,
): Promise<void> =>
  database.withViewer(member, async (tx) => {
    const now = clock.now();
    // After this nobody changes it, so what we read below is what has been sent.
    const { count } = await tx.archiveItem.updateMany({
      where: { id, state: 'draft' },
      data: { changedAt: now },
    });
    const item = count === 0 ? undefined : await contentOf(tx, { id });
    if (!item) throw await whyNot(tx, { id });
    const interview = await interviewOf(tx, id);
    const files = await tx.archiveFile.findMany({
      where: { itemId: id },
      select: {
        ...{ id: true, type: true, size: true, state: true },
        ...{ hidden: true, veiled: true, muted: true, silenced: true, seconds: true },
      },
      take: FILES_OF[item.facts.kind].most + 1,
    });
    const wrong = [
      ...wrongOfItem(item.facts, dayInBulgaria(now)),
      ...((await isStoodBehind(tx, item.giver)) ? [] : ['giver']),
      ...(areFilesOf(item.facts.kind, files) ? [] : ['files']),
      ...(showsPeopleOfToday(item.facts) &&
      files.every(({ hidden }) => hidden.length === 0) &&
      !(await consentsTo(tx, id)).some(({ worth }) => worth === 'stands')
        ? ['hidden']
        : []),
      ...(interview ? missingIn(interview) : []),
    ];
    if (wrong.length > 0) throw refusal(wrong);
    for (const file of files) await endHearing(tx, file);
    await moveItem(tx, 'contributor', { id, to: 'uploaded', now });
    await emit(tx, { name: 'archive_item.sent', about: id });
    for (const file of files)
      if (!isLeftOut(file)) await emit(tx, { name: 'archive_file.hidden', about: file.id });
  });

/** Makes a draft again of an item that has been sent or published. Nobody else sees it any more. */
export const takeItemBack = (member: Member, id: string, tools: ArchiveTools): Promise<void> =>
  move(member, id, 'draft', tools);

/** Removes an item for good, with all that has been told of it. */
export const removeOwnItem = (member: Member, id: string, tools: ArchiveTools): Promise<void> =>
  move(member, id, 'removed', tools);

const move = (
  member: Member,
  id: string,
  to: 'draft' | 'removed',
  { database, clock }: ArchiveTools,
): Promise<void> =>
  database.withViewer(member, (tx) => moveItem(tx, 'contributor', { id, to, now: clock.now() }));

/**
 * Whether the contributor can say that this person has given them the item. What was said before stays possible, so that
 * they can go on with the rest of the draft while they ask again.
 */
async function mayName(
  tx: ViewerTransaction,
  member: Member,
  id: string,
  { giver, now }: { readonly giver: string | null | undefined; readonly now: Date },
): Promise<boolean> {
  if (giver === undefined || giver === null) return true;
  if ((await tx.archiveItem.count({ where: { id, giver } })) > 0) return true;
  await holdGiver(tx, giver);
  return hasGiven(tx, member, { giver, now });
}

/** Whether each of them is on the site and named once. One that has become a part of another is not there. */
async function areThere(
  tx: Pick<ViewerTransaction, 'settlement'>,
  settlements: readonly string[],
): Promise<boolean> {
  if (settlements.length > MOST_SETTLEMENTS) return false;
  const there = await tx.settlement.count({
    where: { id: { in: [...settlements] }, status: { not: 'merged' } },
  });
  return there === settlements.length;
}

/** Who speaks in a recording is told with keepInterview(), because more is asked about them. */
function wrongMentions(mentions: readonly MentionWish[], kind: ItemKind, today: Day): string[] {
  if (mentions.length > MOST_MENTIONS) return ['mentions'];
  return mentions.flatMap((mention, place) =>
    [
      ...(kind === 'audio' && mention.role === 'speaks' ? ['role'] : []),
      ...wrongOfYears(mention, today),
    ].map((part) => `mentions.${String(place)}.${part}`),
  );
}

async function keepSettlements(
  tx: ItemTables,
  { id: memberId }: Member,
  itemId: string,
  settlements: readonly string[],
): Promise<void> {
  await tx.itemSettlement.deleteMany({
    where: { itemId, settlement: { notIn: [...settlements] } },
  });
  await tx.itemSettlement.createMany({
    data: settlements.map((settlement) => ({ itemId, memberId, settlement })),
    skipDuplicates: true,
  });
}

const TOLD = ['name', 'declared', 'bornIn', 'diedIn'] as const;

/**
 * Somebody of whom nothing else is told than before stays, with whatever others have confirmed. Everybody
 * else is written anew, because nobody has confirmed what they have not read. Whoever speaks in a recording is left alone.
 */
async function keepMentions(
  tx: ItemTables,
  { id: memberId }: Member,
  itemId: string,
  {
    mentions: wishes,
    isAudio,
  }: { readonly mentions: readonly MentionWish[]; readonly isAudio: boolean },
): Promise<void> {
  const there = await mentionsOf(tx, itemId);
  const others = there.filter(({ role }) => !(isAudio && role === 'speaks'));
  const kept = new Map(others.map((mention) => [mention.id, mention]));
  const [stay, begin] = [new Map<string, MentionWish>(), [] as MentionWish[]];
  for (const wish of wishes) {
    const before = kept.get(wish.id ?? '');
    const isSame =
      before && !stay.has(before.id) && TOLD.every((part) => before[part] === wish[part]);
    if (isSame) stay.set(before.id, wish);
    else begin.push(wish);
  }
  await tx.personMention.deleteMany({
    where: { itemId, id: { notIn: [...stay.keys()] }, ...(isAudio && { speaker: null }) },
  });
  for (const [id, { role, position }] of stay) {
    await tx.personMention.updateMany({
      where: { id },
      data: { role, ...columnsOfPosition(position) },
    });
  }
  await tx.personMention.createMany({
    data: begin.map(({ role, name, declared, bornIn, diedIn, position }) => ({
      ...{ id: randomUUID(), itemId, memberId, declaredBy: memberId },
      ...{ role, name, declared, bornIn, diedIn, ...columnsOfPosition(position) },
    })),
  });
}
