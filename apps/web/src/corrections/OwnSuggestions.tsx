'use client';

import type { OwnCorrections } from '@rodnapamet/contracts';
import css from '../accounts/Devices.module.css';
import { withDay } from '../accounts/day.ts';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/routing.ts';
import { Rest, usePages } from '../team/Pages.tsx';
import { Changes, type ChangesTexts } from './Changes.tsx';
import type { NameWords } from './words.ts';

export interface OwnSuggestionsTexts {
  readonly title: string;
  readonly sent: string;
  readonly states: Readonly<Record<OwnCorrections['corrections'][number]['state'], string>>;
  readonly source: string;
  readonly reason: string;
  readonly loading: string;
  readonly notLoaded: string;
  readonly more: string;
}

/** What this member has suggested for a place, and what became of it. */
export function OwnSuggestions({
  path,
  texts,
  changes,
  words,
  again,
  language,
  onStale,
}: {
  /** With the place in it. */
  readonly path: string;
  readonly texts: OwnSuggestionsTexts;
  readonly changes: ChangesTexts;
  readonly words: NameWords;
  readonly again: string;
  readonly language: Locale;
  readonly onStale: () => void;
}) {
  const pages = usePages<OwnCorrections>(path, onStale);
  const all = pages.parts.flatMap(({ corrections }) => corrections);
  // Most people have not suggested anything yet, and they need not read that.
  if (all.length === 0 && pages.state === 'resting') return null;
  return (
    <section>
      <h2>{texts.title}</h2>
      <ul className={css['devices']}>
        {all.map(({ id, sentAt, state, decidedAt, source, reason, ...rest }) => (
          <li key={id}>
            <div>
              <b>{withDay(texts.states[state], decidedAt ?? sentAt, language)}</b>
              <span>{withDay(texts.sent, sentAt, language)}</span>
              <Changes changes={rest.changes} texts={changes} words={words} />
              <span>{filled(texts.source, { source })}</span>
              {reason !== null && <p>{filled(texts.reason, { reason })}</p>}
            </div>
          </li>
        ))}
      </ul>
      <Rest of={pages} texts={texts} again={again} />
    </section>
  );
}
