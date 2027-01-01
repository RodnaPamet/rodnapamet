import type { InterviewForm, Relation, ShownAs, StoryKind } from '@rodnapamet/domain';
import type { RawSql } from './corrections.ts';
import type { ViewerTransaction } from './database.ts';

/** A part of a published recording. */
export interface PublishedSound {
  readonly file: string;
  /** Which of the whole recording it is, from 1. */
  readonly part: number;
  readonly seconds: number;
  /** How loud it is as it was sent, so nobody gets it before the muted moments are flat. */
  readonly wave: Uint8Array;
  /** Two numbers for each moment that nobody shall hear: see momentsFrom(). */
  readonly muted: readonly number[];
}

/** The parts of a published recording, one after another. Nothing of it if it is not published at this moment. */
export const soundsToShow = (
  tx: ViewerTransaction,
  item: string,
  most: number,
): Promise<readonly PublishedSound[]> =>
  (tx as unknown as RawSql).$queryRaw<PublishedSound[]>`
    SELECT file, part, seconds, wave, muted
    FROM sounds_to_show(${item}::uuid) ORDER BY part LIMIT ${most}`;

/** One part of it. Nothing if it has not so many. */
export async function soundWithNumber(
  tx: ViewerTransaction,
  item: string,
  part: number,
): Promise<PublishedSound | undefined> {
  const [row] = await (tx as unknown as RawSql).$queryRaw<PublishedSound[]>`
    SELECT file, part, seconds, wave, muted
    FROM sounds_to_show(${item}::uuid) WHERE part = ${part}::integer LIMIT 1`;
  return row;
}

export interface PublishedInterview {
  readonly form: InterviewForm;
  readonly story: StoryKind | null;
}

export async function interviewToShow(
  tx: ViewerTransaction,
  item: string,
): Promise<PublishedInterview | undefined> {
  const [row] = await (tx as unknown as RawSql).$queryRaw<PublishedInterview[]>`
    SELECT form, story FROM interview_to_show(${item}::uuid) LIMIT 1`;
  return row;
}

/** Where a question or a story begins: in which part, and at which second of it. */
export interface PublishedChapter {
  readonly part: number;
  readonly second: number;
  readonly question: number | null;
  readonly title: string | null;
}

export const chaptersToShow = (
  tx: ViewerTransaction,
  item: string,
  most: number,
): Promise<PublishedChapter[]> =>
  (tx as unknown as RawSql).$queryRaw<PublishedChapter[]>`
    SELECT part, second, question, title
    FROM chapters_to_show(${item}::uuid) ORDER BY part, second LIMIT ${most}`;

/** What is kept of somebody who speaks, beside their row in mentionsToJudge(). */
export interface SpeakerToJudge {
  readonly mention: string;
  readonly age: number | null;
  readonly relation: Relation;
  readonly home: string | null;
  readonly shownAs: ShownAs;
  /** They have agreed that everybody reads their name, and have not changed their mind. */
  readonly isNamed: boolean;
}

/** They may be alive, so nothing of them goes any further than to redactSpeakers(). */
export const speakersToJudge = (
  tx: ViewerTransaction,
  item: string,
  most: number,
): Promise<readonly SpeakerToJudge[]> =>
  (tx as unknown as RawSql).$queryRaw<SpeakerToJudge[]>`
    SELECT mention, age, relation, home, shown_as AS "shownAs", is_named AS "isNamed"
    FROM speakers_to_judge(${item}::uuid) ORDER BY place LIMIT ${most}`;
