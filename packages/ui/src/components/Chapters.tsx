import type { ReactNode } from 'react';
import css from './Chapters.module.css';
import type { Moment } from './Player.tsx';

/** A question or a story in a recording. */
export interface Chapter extends Moment {
  readonly name: string;
  /** Where it begins, in words: "2:05". */
  readonly at: string;
}

/** What one can hear in a recording, in its order. Each line plays from its place. */
export function Chapters({
  label,
  chapters,
  now,
  onChoose,
}: {
  readonly label: string;
  readonly chapters: readonly Chapter[];
  /** The place in the list of the one that is heard. */
  readonly now: number | undefined;
  readonly onChoose: (chapter: Chapter) => void;
}): ReactNode {
  return (
    <ol className={css['chapters']} aria-label={label}>
      {chapters.map((chapter, place) => (
        <li key={`${String(chapter.part)} ${String(chapter.second)}`}>
          <button
            type="button"
            aria-current={place === now}
            onClick={() => {
              onChoose(chapter);
            }}
          >
            <span>{chapter.name}</span> <small>{chapter.at}</small>
          </button>
        </li>
      ))}
    </ol>
  );
}
