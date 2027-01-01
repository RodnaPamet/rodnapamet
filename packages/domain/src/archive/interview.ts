import { GROWN_UP, type Day } from '../access/age.ts';
import type { ConsentGiven } from '../consent/purposes.ts';
import { wrongOfYears, type Mention } from './mention.ts';

/**
 * How a conversation goes. "values": somebody completes the same thirteen sentences that everybody is given. "story":
 * they tell one story. "talk": anything else.
 */
export const INTERVIEW_FORMS = ['values', 'story', 'talk'] as const;

export type InterviewForm = (typeof INTERVIEW_FORMS)[number];

/** How many sentences and questions "values" has. Their words are with the words of the site and of the app. */
export const QUESTIONS = 13;

/** "village": what has happened in the place. "life": what the speaker has lived through. */
export const STORY_KINDS = [
  'tale',
  'legend',
  'village',
  'custom',
  'song',
  'craft',
  'life',
  'other',
] as const;

export type StoryKind = (typeof STORY_KINDS)[number];

/** What the speaker is to the contributor. Only the contributor and our team read it. */
export const RELATIONS = [
  'self',
  'parent',
  'grandparent',
  'great_grandparent',
  'spouse',
  'sibling',
  'kin',
  'neighbour',
  'friend',
  'other',
] as const;

export type Relation = (typeof RELATIONS)[number];

const STRANGERS: readonly Relation[] = ['neighbour', 'friend', 'other'];

/** What stands beside the recording of somebody who may be alive, unless they agree that their name does. */
export const SHOWN_AS = ['initials', 'age'] as const;

export type ShownAs = (typeof SHOWN_AS)[number];

/** In one recording. With more of them nobody can say who agrees to what. */
export const MOST_SPEAKERS = 6;
export const MOST_CHAPTERS = 200;
export const CHAPTER_TITLE = 150;

/** For how long nobody else hears a recording after the last of its speakers has agreed. */
export const DAYS_TO_RECONSIDER = 14;

/** From here on the recording is about something else. */
export interface Chapter {
  /** An interview can come in several files. */
  readonly file: string;
  readonly second: number;
  /** From 1, and only in "values". */
  readonly question: number | null;
  /** Needed without a question. */
  readonly title: string | null;
}

/** What the contributor tells of somebody who speaks. */
export interface ToldSpeaker extends Pick<
  Mention,
  'id' | 'name' | 'declared' | 'bornIn' | 'diedIn'
> {
  /** On the day of the recording. */
  readonly age: number | null;
  readonly relation: Relation;
  readonly shownAs: ShownAs;
}

export interface Interview {
  readonly form: InterviewForm | null;
  readonly story: StoryKind | null;
  readonly chapters: readonly Chapter[];
  readonly speakers: readonly ToldSpeaker[];
}

/**
 * The parts of an interview that cannot be right, as "speakers.0.age". The length of each file is known once it has
 * been looked at.
 */
export function wrongOfInterview(
  { form, story, chapters, speakers }: Interview,
  files: ReadonlyMap<string, number | null>,
  today: Day,
): string[] {
  return [
    ...(story !== null && form !== 'story' ? ['story'] : []),
    ...chapters.flatMap((chapter, place) =>
      wrongOfChapter(chapter, {
        isOfValues: form === 'values',
        before: chapters.slice(0, place),
        files,
      }).map((part) => `chapters.${String(place)}.${part}`),
    ),
    ...speakers.flatMap((speaker, place) =>
      wrongOfSpeaker(speaker, speakers.slice(0, place), today).map(
        (part) => `speakers.${String(place)}.${part}`,
      ),
    ),
  ];
}

function wrongOfChapter(
  { file, second, question, title }: Chapter,
  {
    isOfValues,
    before,
    files,
  }: {
    readonly isOfValues: boolean;
    readonly before: readonly Chapter[];
    readonly files: ReadonlyMap<string, number | null>;
  },
): string[] {
  const length = files.get(file);
  if (length === undefined) return ['file'];
  const isTaken = before.some((other) => other.file === file && other.second === second);
  return [
    ...(isTaken || (length !== null && second >= length) ? ['second'] : []),
    ...(question !== null && !isOfValues ? ['question'] : []),
    ...(question === null && title === null ? ['title'] : []),
  ];
}

function wrongOfSpeaker(
  speaker: ToldSpeaker,
  before: readonly ToldSpeaker[],
  today: Day,
): string[] {
  const { id, name, relation, declared } = speaker;
  const isYou = relation === 'self';
  return [
    ...(before.some((other) => other.id === id) ? ['id'] : []),
    ...(initialsOf(name) === '' ? ['name'] : []),
    ...(isYou && before.some((other) => other.relation === 'self') ? ['relation'] : []),
    ...wrongOfYears(speaker, today),
    ...(isYou && declared !== 'living' ? ['declared'] : []),
    ...(isYoung(speaker, today) ? ['age'] : []),
  ];
}

/**
 * The voice of a child is published with nobody's consent, as their face is always covered. Somebody who was young in
 * the recording can have grown up since.
 */
function isYoung({ declared, age, bornIn }: ToldSpeaker, today: Day): boolean {
  if (declared === 'deceased' || (age === null && bornIn === null)) return false;
  const isGrownNow = bornIn !== null && Number(today.slice(0, 4)) - bornIn > GROWN_UP;
  return !isGrownNow && (age === null || age < GROWN_UP);
}

/** What is still missing before others may look at it. */
export const missingOfInterview = ({ form, story, speakers }: Interview): string[] => [
  ...(form === null ? ['form'] : []),
  ...(form === 'story' && story === null ? ['story'] : []),
  ...(speakers.length === 0 ? ['speakers'] : []),
  ...speakers.flatMap(({ age, declared }, place) =>
    age === null && declared !== 'deceased' ? [`speakers.${String(place)}.age`] : [],
  ),
];

/** "remembered": the speaker has died, and somebody of the family agrees in their place. */
export type SpeakerPurpose = 'recording' | 'remembered';

export const purposeFor = ({ declared }: Pick<ToldSpeaker, 'declared'>): SpeakerPurpose =>
  declared === 'deceased' ? 'remembered' : 'recording';

/**
 * Whether the contributor can write it down like this. They tap for themselves, and for somebody of their own family
 * who has died. For other dead somebody of theirs says it to the contributor or signs it. Everybody who lives says it in
 * the recording itself or signs it, so that there is more than the word of the contributor.
 */
export function canAgree(
  { declared, relation }: Pick<ToldSpeaker, 'declared' | 'relation'>,
  way: ConsentGiven,
  isHeard: boolean,
): boolean {
  if (relation === 'self') return way === 'tap' && !isHeard;
  if (declared === 'deceased') return !isHeard && !(way === 'tap' && STRANGERS.includes(relation));
  return isHeard ? way === 'spoken' : way === 'signed';
}

/** What is written down about one agreement of a speaker. */
export interface SpeakerConsent {
  readonly purpose: SpeakerPurpose;
  readonly way: ConsentGiven;
  readonly givenAt: Date;
  /** When it was taken back. */
  readonly endedAt: Date | null;
}

/**
 * Whether this speaker stands behind the recording as it is. What a speaker has said counts also after their death. A
 * consent in place of somebody counts for nothing once they turn out to be alive, the word of the contributor for
 * nothing once it is somebody else who speaks, and none counts for a file that came after it.
 */
export function isSpokenFor(
  { declared, relation }: Pick<ToldSpeaker, 'declared' | 'relation'>,
  consent: SpeakerConsent | undefined,
  {
    isHeard,
    lastFile,
  }: {
    /** The place in the recording where they say it is still there. */
    readonly isHeard: boolean;
    readonly lastFile: Date | null;
  },
): boolean {
  // Without a consent this is undefined, which is not null either.
  if (consent?.endedAt !== null) return false;
  const { purpose, way, givenAt } = consent;
  const isForThem = purpose === 'remembered';
  if (isForThem && declared !== 'deceased') return false;
  const who = { declared: isForThem ? 'deceased' : 'living', relation } as const;
  if (!canAgree(who, way, isHeard && !isForThem)) return false;
  return lastFile === null || lastFile <= givenAt;
}

const DAY = 24 * 60 * 60 * 1000;

/** When others may hear a recording at the earliest: each speaker has some days to think it over. */
export const heardFrom = (givenAt: readonly Date[]): Date =>
  new Date(Math.max(...givenAt.map(Number)) + DAYS_TO_RECONSIDER * DAY);

/** "Донка Иванова" is "Д. И.". Of "баба Гана" only the name counts. */
export function initialsOf(name: string): string {
  const words = name.split(/[\s.]+/u).flatMap((word) => /\p{L}/u.exec(word)?.[0] ?? []);
  const names = words.filter((letter) => letter !== letter.toLowerCase());
  return (names.length > 0 ? names : words.slice(0, 1))
    .map((letter) => `${letter.toUpperCase()}.`)
    .join(' ');
}
