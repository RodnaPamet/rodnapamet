import type { Change, NameFact, PlaceChanges, Point, TextChange } from '@rodnapamet/domain';
import { fill } from '../fill.ts';
import type { Language } from './day.ts';

/** How the copy says what somebody suggested for the page of a settlement. */
export interface ChangeTexts {
  readonly ours: string;
  readonly point: string;
  readonly nowhere: string;
  readonly added: string;
  readonly removed: string;
  readonly renamed: string;
  readonly kinds: Readonly<Record<NameFact['kind'], string>>;
  readonly since: string;
  readonly until: string;
  readonly history: string;
  readonly noHistory: string;
}

/** Everything that somebody suggested for the page of a settlement, as one reads it. */
export function changesInWords(
  { ours, point, names = [], history }: PlaceChanges,
  texts: ChangeTexts,
  language: Language,
): string {
  const spot = (one: Point | null) => (one ? `${one.latitude}, ${one.longitude}` : texts.nowhere);
  const parts = [
    ours && fill(texts.ours, { before: ours.before ?? '', after: ours.after ?? '' }),
    point && fill(texts.point, { before: spot(point.before), after: spot(point.after) }),
    ...names.map((name) => nameInWords(name, texts, language)),
    history && (history.after ? fill(texts.history, { ...history.after }) : texts.noHistory),
  ];
  return parts.filter((part) => part !== undefined).join('; ');
}

function nameInWords({ before, after }: Change<NameFact>, texts: ChangeTexts, language: Language) {
  const languages = new Intl.DisplayNames(language, { type: 'language' });
  const written = ({ name, language: of, kind, since, until }: NameFact) => {
    const about = [
      ...[languages.of(of), texts.kinds[kind]],
      ...(since === null ? [] : [fill(texts.since, { year: String(since) })]),
      ...(until === null ? [] : [fill(texts.until, { year: String(until) })]),
    ];
    return `${name} (${about.join(', ')})`;
  };
  if (before && after) {
    return fill(texts.renamed, { before: written(before), after: written(after) });
  }
  if (after) return fill(texts.added, { name: written(after) });
  return before ? fill(texts.removed, { name: written(before) }) : undefined;
}

/** How the copy says what somebody suggested for a text. */
export interface LineTexts {
  readonly changed: string;
  readonly added: string;
  readonly removed: string;
  readonly nothing: string;
}

/** Everything that somebody has put right in the text of a page, as one reads it. */
export const linesInWords = (changes: readonly TextChange[], texts: LineTexts): string =>
  changes
    .map(({ before: gone, after: come }) => {
      const [before, after] = [gone.join(' / '), come.join(' / ')];
      const text = before ? (after ? texts.changed : texts.removed) : texts.added;
      return fill(text, { before, after });
    })
    .join('; ') || texts.nothing;
