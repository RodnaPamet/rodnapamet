import type { SettlementKind } from '../places/catalogue.ts';
import type { InterviewForm } from './interview.ts';

// What the app of 2021 wrote down of a recording. Its words are only known here.

const KINDS: ReadonlyMap<string, SettlementKind> = new Map([
  ['с.', 'village'],
  ['гр.', 'town'],
  ['ман.', 'monastery'],
]);

export interface PlaceOfOldApp {
  /** Without what it belongs to: "с. Абланица". */
  readonly written: string;
  readonly kind: SettlementKind;
  readonly name: string;
  readonly municipality: string;
  readonly region: string;
}

/** The place as the app's list wrote it: "с. Абланица, Хаджидимово, Благоевград". */
export function placeOfOldApp(written: string): PlaceOfOldApp | undefined {
  const [, short = '', name, municipality, region] =
    /^(\S+) ([^,]+), ([^,]+), ([^,]+)$/.exec(written.trim()) ?? [];
  const kind = KINDS.get(short);
  if (kind === undefined || !name || !municipality || !region) return undefined;
  return { written: `${short} ${name}`, kind, name, municipality, region };
}

export type FormOfOldApp = Exclude<InterviewForm, 'talk'>;

/** The app told two kinds of recordings apart, and counted them. */
const FORMS: Readonly<Record<number, FormOfOldApp>> = { 0: 'values', 1: 'story' };

export const formOfOldApp = (counted: number): FormOfOldApp | undefined => FORMS[counted];

/** It put the name of the kind where a description belongs. That says nothing of the recording itself. */
const NO_DESCRIPTION = new Set(['ценности', 'история', 'приказка']);

export const saysNothing = (description: string): boolean =>
  NO_DESCRIPTION.has(description.trim().toLowerCase());
