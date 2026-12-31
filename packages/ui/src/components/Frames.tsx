import type { CSSProperties, ReactNode } from 'react';
import css from './Frames.module.css';

export interface Framed {
  /** Says what happens and with what: "Разгледайте: Къщата". */
  readonly label: string;
  readonly picture: ReactNode;
  /** The width of the first by its height, so that a tall one is not larger than the screen. */
  readonly ratio?: number;
}

/** Pictures in the golden frame that can be opened: the first large, the others small below it. */
export function Frames({
  frames,
  onOpen,
}: {
  readonly frames: readonly Framed[];
  /** Counted from 1. */
  readonly onOpen: (number: number) => void;
}) {
  return (
    <div className={css['frames']}>
      {frames.map(({ label, picture, ratio }, index) => (
        <button
          type="button"
          key={label}
          aria-label={label}
          style={{ '--ratio': ratio } as CSSProperties}
          onClick={() => {
            onOpen(index + 1);
          }}
        >
          {picture}
        </button>
      ))}
    </div>
  );
}
