import type { InterviewBody, OwnItemPage } from '@rodnapamet/contracts';
import {
  clockOf,
  INTERVIEW_FORMS,
  type InterviewForm,
  momentsFrom,
  type MutedMoment,
  numbersOfMoments,
  QUESTIONS,
} from '@rodnapamet/domain';
import type { PlayerPart } from '@rodnapamet/ui';
import { put } from '../draft.ts';
import type { Keep } from '../questions/Step.tsx';

/** What the server tells of a recording. */
export type OwnInterview = NonNullable<OwnItemPage['interview']>;
export type OwnConsent = NonNullable<OwnInterview['speakers'][number]['consent']>;

/** What this form tells. An app from before there were muted moments says nothing of them, but the form always does. */
export interface WholeInterview extends InterviewBody {
  readonly muted: NonNullable<InterviewBody['muted']>;
}

export type Told = WholeInterview['speakers'][number];
export type Chapter = WholeInterview['chapters'][number];
/** What nobody else shall hear in one of the files. */
export type Muted = WholeInterview['muted'][number];

/** A place in one of the files. */
export type Heard = Pick<Chapter, 'file' | 'second'>;

/** What the server tells of an interview and its files, in the form in which it wants to hear it again. */
export const interviewOf = (
  { form, story, chapters, speakers }: OwnInterview,
  files: readonly Pick<OwnItemPage['files'][number], 'id' | 'muted'>[],
): WholeInterview => ({
  ...{ form, story, chapters },
  muted: files.flatMap(({ id, muted }) => (muted.length > 0 ? [{ file: id, moments: muted }] : [])),
  speakers: speakers.map(({ who }) => ({
    ...{ id: who.id, name: who.name ?? '', declared: who.declared ?? 'unknown' },
    ...{ bornIn: who.bornIn ?? null, diedIn: who.diedIn ?? null, age: who.age ?? null },
    ...{ relation: who.relation ?? 'other', home: who.settlement ?? null },
    shownAs: who.shownAs ?? 'initials',
  })),
});

export const interviewKeeperOf =
  (
    path: string,
    interview: WholeInterview,
    onKept: (interview: WholeInterview) => void,
  ): Keep<WholeInterview> =>
  (changes) =>
    Object.keys(changes).length === 0
      ? Promise.resolve('kept')
      : put(path, { ...interview, ...changes }, onKept);

/** One file of a recording that we have looked at. */
export interface Part extends PlayerPart {
  /** The number of its file. */
  readonly file: string;
}

/** Our copies of the files that can be played already. */
export function partsOf(
  { files }: Pick<OwnItemPage, 'files'>,
  /** From the contract, with "{id}" and "{name}" in it. */
  path: string,
  nameOf: (number: number) => string,
): Part[] {
  return files.flatMap(({ id, views, seconds, wave }, place) =>
    views.includes('sound') && seconds !== undefined
      ? [
          {
            ...{ file: id, name: nameOf(place + 1), seconds, wave: wave ?? [] },
            src: path.replace('{id}', id).replace('{name}', 'sound'),
          },
        ]
      : [],
  );
}

/** Such as "2:05", or "Част 2, 2:05" where there is more than one part. */
export function placeIn(parts: readonly Part[], { file, second }: Heard): string {
  const part = parts.length > 1 && parts.find((one) => one.file === file);
  return part ? `${part.name}, ${clockOf(second)}` : clockOf(second);
}

/** The chapters as they are heard, one after another. */
export const inTheirOrder = (
  chapters: readonly Chapter[],
  parts: readonly Pick<Part, 'file'>[],
): Chapter[] => {
  const placeOf = ({ file }: Chapter) => parts.findIndex((part) => part.file === file);
  return chapters.toSorted(
    (one, other) => placeOf(one) - placeOf(other) || one.second - other.second,
  );
};

/** The first of the questions that has no chapter yet, from 1. */
export const nextQuestion = (chapters: readonly Chapter[]): number | null =>
  Array.from({ length: QUESTIONS }, (_, before) => before + 1).find((question) =>
    chapters.every((chapter) => chapter.question !== question),
  ) ?? null;

/** What a chapter is called: by its own title, or by the words of its question. */
export const titleOf = ({ question, title }: Chapter, questions: readonly string[]): string =>
  title ?? questions[(question ?? 0) - 1] ?? '';

/** Only an interview along the questions has chapters for them. In any other their words become titles. */
export const withForm = (
  chapters: readonly Chapter[],
  form: InterviewForm | null,
  questions: readonly string[],
): readonly Chapter[] =>
  form === 'values'
    ? chapters
    : chapters.map((chapter) => ({
        ...chapter,
        question: null,
        title: titleOf(chapter, questions),
      }));

/** What somebody has chosen, or null if it is none of these. */
export const oneOf = <Value extends string>(
  values: readonly Value[],
  said: string | null,
): Value | null => values.find((value) => value === said) ?? null;

export const formIn = (said: string | null) => oneOf(INTERVIEW_FORMS, said);

export interface InFile {
  readonly file: string;
  readonly moment: MutedMoment;
}

/** With one more moment that is silent. Those that touch each other become one. */
export function withMoment(muted: readonly Muted[], { file, moment }: InFile): readonly Muted[] {
  const before = muted.find((one) => one.file === file)?.moments ?? [];
  const moments = momentsFrom(numbersOfMoments([...before, moment]));
  return [...muted.filter((one) => one.file !== file), { file, moments }];
}

/** Without it. Its file stays in the list, so the question does not disappear under somebody's hands. */
export const withoutMoment = (
  muted: readonly Muted[],
  { file, moment }: InFile,
): readonly Muted[] =>
  muted.map((one) =>
    one.file === file ? { file, moments: one.moments.filter((other) => other !== moment) } : one,
  );
