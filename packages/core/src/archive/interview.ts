import { Refusal } from '@rodnapamet/contracts';
import type { ViewerTransaction } from '@rodnapamet/db';
import {
  dayInBulgaria,
  FILES_OF,
  isSpokenFor,
  missingOfInterview,
  MOST_CHAPTERS,
  MOST_SPEAKERS,
  redactSpeakers,
  regionOf,
  wrongOfInterview,
  wrongOfMuted,
  type Chapter,
  type ConsentGiven,
  type Interview,
  type Member,
  type MutedInFile,
  type Period,
  type ShownSpeaker,
  type Speaker,
  type SpeakerConsent,
  type ToldSpeaker,
  type Worth,
} from '@rodnapamet/domain';
import { MENTION, mentionIn } from './content.ts';
import { keepMuted } from './hide.ts';
import { holdDraft, type ItemTables } from './move.ts';
import type { ArchiveTools } from './own.ts';
import { refusal } from './refusal.ts';

/** Somebody who speaks in a recording. The sender chooses the number, so that the same interview can be sent twice. */
export interface SpeakerWish extends ToldSpeaker {
  /** The settlement they are from. */
  readonly home: string | null;
}

/** All that the contributor tells of an interview. What is missing here is deleted, also the consent of a speaker. */
export interface InterviewWish extends Omit<Interview, 'speakers'> {
  readonly speakers: readonly SpeakerWish[];
  /** What nobody else shall hear. Nothing changes if an app does not know of it, and so does not say. */
  readonly muted?: readonly MutedInFile[] | undefined;
}

/** Where in the recording somebody can be heard agreeing, in seconds. */
export interface Heard {
  readonly file: string;
  readonly from: number;
  readonly to: number;
}

/** What a speaker has agreed to, and whether it still counts. */
export interface SpeakerAgreement {
  readonly way: ConsentGiven;
  readonly givenAt: Date;
  readonly worth: Worth;
  /** Everybody may also read their name and where they are from. */
  readonly isNamed: boolean;
  readonly heard: Heard | null;
}

/** An interview as its contributor sees it. */
export interface OwnInterview extends Pick<Interview, 'form' | 'story'> {
  readonly chapters: readonly Chapter[];
  readonly speakers: readonly {
    readonly who: ShownSpeaker;
    readonly consent: SpeakerAgreement | null;
  }[];
}

/** Keeps what the contributor tells of an interview while it is a draft, as keepDraft() does for the rest. */
export const keepInterview = (
  member: Member,
  itemId: string,
  { form, story, chapters, speakers, muted }: InterviewWish,
  { database, clock }: ArchiveTools,
): Promise<void> =>
  database.withViewer(member, async (tx) => {
    const [memberId, now] = [member.id, clock.now()];
    await holdDraft(tx, { id: itemId, kind: { in: ['audio'] } }, now);
    const files = await tx.archiveFile.findMany({
      where: { itemId },
      select: { id: true, seconds: true, muted: true },
      take: FILES_OF.audio.most,
    });
    const told = { form, story, chapters, speakers };
    const lengths = new Map(files.map(({ id, seconds }) => [id, seconds]));
    const wrong = [
      ...(speakers.length > MOST_SPEAKERS ? ['speakers'] : []),
      ...(chapters.length > MOST_CHAPTERS ? ['chapters'] : []),
      ...wrongOfInterview(told, lengths, dayInBulgaria(now)),
      ...wrongOfMuted(muted ?? [], lengths),
      ...(await wrongHomes(tx, speakers)),
    ];
    if (wrong.length > 0) throw refusal(wrong);
    await tx.archiveItem.updateMany({ where: { id: itemId }, data: { interview: form, story } });
    await keepSpeakers(tx, { itemId, memberId }, speakers);
    await tx.recordingChapter.deleteMany({ where: { itemId } });
    await tx.recordingChapter.createMany({
      data: chapters.map(({ file, ...chapter }) => ({
        ...{ ...chapter, fileId: file, itemId, memberId },
      })),
    });
    if (muted) await keepMuted(tx, files, muted);
  });

/** A settlement that has become a part of another is not one where somebody is from. */
async function wrongHomes(
  tx: Pick<ViewerTransaction, 'settlement'>,
  speakers: readonly SpeakerWish[],
): Promise<string[]> {
  const homes = speakers.flatMap(({ home }) => home ?? []);
  const found = await tx.settlement.findMany({
    where: { id: { in: homes }, status: { not: 'merged' } },
    select: { id: true },
    take: MOST_SPEAKERS,
  });
  const there = new Set(found.map(({ id }) => id));
  return speakers.flatMap(({ home }, place) =>
    home === null || there.has(home) ? [] : [`speakers.${String(place)}.home`],
  );
}

/**
 * A speaker who stays keeps their consent. Whether it still counts after what has been changed is asked when the item is
 * sent. Whoever has confirmed what was told before has to do it again: the database forgets it.
 */
async function keepSpeakers(
  tx: Pick<ViewerTransaction, 'personMention' | 'speaker'>,
  { itemId, memberId }: { readonly itemId: string; readonly memberId: string },
  wishes: readonly SpeakerWish[],
): Promise<void> {
  const ids = wishes.map(({ id }) => id);
  await tx.personMention.deleteMany({ where: { itemId, role: 'speaks', id: { notIn: ids } } });
  const stay = await tx.speaker.findMany({
    where: { itemId },
    select: { id: true },
    take: MOST_SPEAKERS,
  });
  const kept = new Set(stay.map(({ id }) => id));
  for (const [place, wish] of wishes.entries()) {
    const { id, name, declared, bornIn, diedIn, age, relation, home, shownAs } = wish;
    const person = { name, declared, bornIn, diedIn };
    const speaker = { position: place + 1, age, relation, home, shownAs };
    if (kept.has(id)) {
      await tx.personMention.updateMany({ where: { id }, data: person });
      await tx.speaker.updateMany({ where: { id }, data: speaker });
      continue;
    }
    const { count } = await tx.personMention.createMany({
      data: { ...person, id, itemId, memberId, role: 'speaks', declaredBy: memberId },
      skipDuplicates: true,
    });
    // The number comes from outside. This one belongs to somebody else, who stays as they are.
    if (count === 0) throw new Refusal('conflict');
    await tx.speaker.createMany({ data: { ...speaker, id, itemId, memberId } });
  }
}

/** A speaker with their consent, as the database keeps them. Not for the eyes of others. */
interface KeptSpeaker extends Speaker {
  readonly consent: SpeakerAgreement | null;
}

/** An interview with all that is kept of it. Not for the eyes of others. */
export interface KeptInterview extends Pick<Interview, 'form' | 'story'> {
  readonly chapters: readonly Chapter[];
  readonly speakers: readonly KeptSpeaker[];
}

const SPEAKER = {
  ...{ age: true, relation: true, home: true, shownAs: true },
  ...{ consentId: true, namedId: true, heardIn: true, heardFrom: true, heardTo: true },
  mention: { select: MENTION },
  place: { select: { municipality: true } },
} as const;

/** What is told of the interview in this item. Nothing if it is not a recording. */
export async function interviewOf(
  tx: ItemTables & Pick<ViewerTransaction, 'consent' | 'speaker'>,
  itemId: string,
): Promise<KeptInterview | null> {
  const item = await tx.archiveItem.findFirst({
    where: { id: itemId, kind: 'audio' },
    select: { interview: true, story: true },
  });
  if (!item) return null;
  const chapters = await tx.recordingChapter.findMany({
    where: { itemId },
    orderBy: [{ file: { position: 'asc' } }, { second: 'asc' }],
    select: { fileId: true, second: true, question: true, title: true },
    take: MOST_CHAPTERS,
  });
  const rows = await tx.speaker.findMany({
    where: { itemId },
    orderBy: { position: 'asc' },
    select: SPEAKER,
    take: MOST_SPEAKERS,
  });
  const ids = rows.flatMap(({ consentId, namedId }) => [consentId ?? [], namedId ?? []].flat());
  const given = await tx.consent.findMany({
    where: { id: { in: ids } },
    select: {
      ...{ id: true, purpose: true, way: true, givenAt: true },
      withdrawal: { select: { withdrawnAt: true } },
    },
    take: 2 * MOST_SPEAKERS,
  });
  const consents = new Map(given.map((each) => [each.id, each]));
  const files = await tx.archiveFile.aggregate({ where: { itemId }, _max: { begunAt: true } });
  const lastFile = files._max.begunAt;
  return {
    ...{ form: item.interview, story: item.story },
    chapters: chapters.map(({ fileId, ...chapter }) => ({ ...chapter, file: fileId })),
    speakers: rows.map(({ mention, place, home, consentId, namedId, ...row }) => {
      const consent = consents.get(consentId ?? '');
      const named = consents.get(namedId ?? '');
      const isNamed = named?.withdrawal === null;
      const { age, relation, shownAs, heardIn, heardFrom: from, heardTo: to } = row;
      const heard =
        heardIn === null || from === null || to === null ? null : { file: heardIn, from, to };
      const who = { ...mentionIn(mention), age, relation, shownAs, isNamed };
      const agreement: SpeakerConsent | undefined = consent && {
        ...{ purpose: consent.purpose === 'remembered' ? consent.purpose : 'recording' },
        way: consent.way,
        ...{ givenAt: consent.givenAt, endedAt: consent.withdrawal?.withdrawnAt ?? null },
      };
      const stands = isSpokenFor(who, agreement, { isHeard: heard !== null, lastFile });
      return {
        ...who,
        home: home === null ? null : { settlement: home, region: regionIn(place?.municipality) },
        consent: agreement
          ? {
              ...{ way: agreement.way, givenAt: agreement.givenAt, isNamed, heard },
              worth: worthFor(stands, agreement.endedAt),
            }
          : null,
      };
    }),
  };
}

const regionIn = (municipality: string | null | undefined): string | null =>
  municipality ? regionOf(municipality) : null;

const worthFor = (stands: boolean, endedAt: Date | null): Worth => {
  if (stands) return 'stands';
  return endedAt === null ? 'overtaken' : 'ended';
};

/** The same for the contributor, who reads all that they have told. */
export const asOwnInterview = (
  member: Member,
  { form, story, chapters, speakers }: KeptInterview,
  { when, now }: { readonly when: Period; readonly now: Date },
): OwnInterview => {
  const item = { contributor: member.id, when };
  const seen = redactSpeakers(member, item, speakers, dayInBulgaria(now));
  return {
    ...{ form, story, chapters },
    speakers: speakers.flatMap(({ consent }, place) => {
      const who = seen[place];
      return who ? [{ who, consent }] : [];
    }),
  };
};

/** What keeps a recording from being sent, as "interview.speakers.0.consent". */
export const missingIn = (interview: KeptInterview): string[] =>
  [
    ...missingOfInterview(interview),
    ...interview.speakers.flatMap(({ consent }, place) =>
      consent?.worth === 'stands' ? [] : [`speakers.${String(place)}.consent`],
    ),
  ].map((part) => `interview.${part}`);
