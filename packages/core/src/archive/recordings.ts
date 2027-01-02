import { Refusal } from '@rodnapamet/contracts';
import {
  chaptersToShow,
  fileToShow,
  interviewToShow,
  isWrittenDown,
  soundsToShow,
  soundWithNumber,
  speakersToJudge,
  type Database,
  type PublishedChapter,
  type ViewerTransaction,
} from '@rodnapamet/db';
import {
  FILES_OF,
  momentsFrom,
  MOST_CHAPTERS,
  MOST_SPEAKERS,
  redactSpeakers,
  VISITOR,
  waveWithout,
  type InterviewForm,
  type Mention,
  type Period,
  type ShownSpeaker,
  type StoryKind,
} from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import type { Links } from '../links.ts';
import { REGION, regionIn } from './region.ts';
import { linkFor, type FileLink, type FileToLink } from './show.ts';

/** A part of a recording. */
export interface PublicSound {
  readonly seconds: number;
  /** How loud it is from its beginning to its end, each from 0 to 255. */
  readonly wave: number[];
}

/** What everybody can hear of a recording, and who speaks. */
export interface Heard {
  /** Nothing if nobody has told what kind of interview it is. */
  readonly form: InterviewForm | null;
  readonly story: StoryKind | null;
  /** In the order of the contributor, each with what they agreed to. */
  readonly speakers: readonly ShownSpeaker[];
  /** One after another, never without any. */
  readonly sounds: readonly PublicSound[];
  /** Where each question or story begins. Their parts are counted from 1, as the addresses of the sounds are. */
  readonly chapters: readonly PublishedChapter[];
  /** Whether there is silence in it on purpose. Else people would think that their device is broken. */
  readonly isMuted: boolean;
  /** Whether somebody has written down what is said in it. */
  readonly isWritten: boolean;
}

interface About {
  /** Everybody who is mentioned in it, also those who do not speak. */
  readonly people: readonly Mention[];
  readonly when: Period;
  readonly today: string;
}

/** What there is to hear in a published recording. Nothing if there is no sound. */
export async function heardIn(
  tx: ViewerTransaction,
  id: string,
  { people, when, today }: About,
): Promise<Heard | undefined> {
  const sounds = await soundsToShow(tx, id, FILES_OF.audio.most);
  if (sounds.length === 0) return undefined;
  const interview = await interviewToShow(tx, id);
  const kept = await speakersToJudge(tx, [id], MOST_SPEAKERS);
  const homes = await tx.settlement.findMany({
    where: { id: { in: kept.flatMap(({ home }) => home ?? []) } },
    select: { id: true, ...REGION },
    take: MOST_SPEAKERS,
  });
  const speakers = kept.flatMap(({ mention, home, ...speaker }) => {
    const who = people.find((each) => each.id === mention);
    const region = regionIn(homes.find((each) => each.id === home));
    return who
      ? [{ ...who, ...speaker, home: home === null ? null : { settlement: home, region } }]
      : [];
  });
  return {
    form: interview?.form ?? null,
    story: interview?.story ?? null,
    speakers: redactSpeakers(VISITOR, { contributor: null, when }, speakers, today),
    sounds: sounds.map(({ seconds, wave, muted }) => ({
      seconds,
      wave: waveWithout(wave, seconds, momentsFrom(muted)),
    })),
    chapters: await chaptersToShow(tx, id, MOST_CHAPTERS),
    isMuted: sounds.some(({ muted }) => muted.length > 0),
    isWritten: await isWrittenDown(tx, id),
  };
}

export interface PartOfRecording {
  readonly item: string;
  /** From 1. */
  readonly number: number;
}

/** The way to the sound of a part, without the moments that nobody shall hear. */
export async function wayToSound(
  { item, number }: PartOfRecording,
  tools: {
    readonly database: Pick<Database, 'withViewer'>;
    readonly links: Links;
    readonly clock: Clock;
  },
): Promise<FileLink> {
  const { file, part } = await tools.database.withViewer(VISITOR, (tx) =>
    soundIn(tx, { item, number }),
  );
  return linkFor(file, part, tools);
}

/** The file with a part of a recording, for whoever this transaction belongs to. */
export async function soundIn(
  tx: ViewerTransaction,
  { item, number }: PartOfRecording,
): Promise<FileToLink> {
  const sound = await soundWithNumber(tx, item, number);
  if (!sound) throw new Refusal('not_found');
  const file = await fileToShow(tx, sound.file, 1);
  return { file, part: { id: sound.file, name: 'sound', page: 1 } };
}
