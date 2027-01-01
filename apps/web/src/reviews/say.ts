import type { OpenedReview, ReviewQueue } from '@rodnapamet/contracts';
import { clockOf } from '@rodnapamet/domain';
import { withDay } from '../accounts/day.ts';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/locales.ts';
import type { ReviewTexts } from './texts.ts';

type Consent = Pick<OpenedReview['consents'][number], 'way' | 'givenAt' | 'worth'>;
type Person = Partial<Pick<OpenedReview['mentions'][number], 'declared' | 'bornIn' | 'diedIn'>>;

/** "Беленица (Трявна)", because many villages have the same name. */
export const sayPlace = ({
  name,
  municipality,
}: ReviewQueue['items'][number]['places'][number]): string =>
  municipality === null ? name : `${name} (${municipality})`;

/** How and when somebody has agreed, and whether that still counts. */
export const sayConsent = (
  { way, givenAt, worth }: Consent,
  { consent }: Pick<ReviewTexts, 'consent'>,
  language: Locale,
): string => `${withDay(consent[way], givenAt, language)}: ${consent[worth]}`;

/** Whether somebody is said to be alive, and the years of their life. */
export const sayLife = (
  { declared, bornIn, diedIn }: Person,
  { told }: Pick<ReviewTexts, 'told'>,
): readonly string[] => [
  ...(declared ? [told.declared[declared]] : []),
  ...(bornIn === undefined ? [] : [filled(told.born, { year: String(bornIn) })]),
  ...(diedIn === undefined ? [] : [filled(told.died, { year: String(diedIn) })]),
];

/** "Част 2, 1:05", or only the time if a recording has one part. */
export const sayMoment = (part: string | undefined, second: number): string =>
  part === undefined ? clockOf(second) : `${part}, ${clockOf(second)}`;
