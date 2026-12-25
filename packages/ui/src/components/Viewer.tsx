'use client';

import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { FullScreen } from './FullScreen.tsx';
import css from './Viewer.module.css';

export interface ViewerPicture {
  readonly title: string;
  /** As it stands on the page. */
  readonly small: ReactNode;
  /** As large as we have it. Loaded only when somebody looks. */
  readonly large: ReactNode;
}

/** Pictures in the golden frame that open to the full screen, one after another. */
export function Viewer({
  pictures,
  labels,
}: {
  readonly pictures: readonly ViewerPicture[];
  readonly labels: Readonly<Record<'open' | 'close' | 'back' | 'on' | 'closer', string>>;
}) {
  const [at, setAt] = useState<number>();
  const [closer, setCloser] = useState(false);
  const last = pictures.length - 1;
  const shown = at === undefined ? undefined : pictures[at];

  const turn = (by: number) => {
    setCloser(false);
    setAt((now = 0) => Math.min(last, Math.max(0, now + by)));
  };
  const onKeyDown = ({ key }: KeyboardEvent) => {
    // A picture that is larger than the screen needs the arrows itself.
    if (closer) return;
    if (key === 'ArrowLeft') turn(-1);
    if (key === 'ArrowRight') turn(1);
  };

  return (
    <>
      <div className={css['pictures']}>
        {pictures.map(({ title, small }, index) => (
          <button
            type="button"
            key={title}
            aria-label={`${labels.open}: ${title}`}
            onClick={() => {
              setAt(index);
            }}
          >
            {small}
          </button>
        ))}
      </div>
      <FullScreen
        title={shown?.title ?? labels.open}
        closeLabel={labels.close}
        open={shown !== undefined}
        onClose={() => {
          setAt(undefined);
          setCloser(false);
        }}
      >
        <div
          className={`${css['stage']} ${closer ? css['closer'] : ''}`}
          onKeyDown={onKeyDown}
          role="group"
          aria-label={shown?.title}
          tabIndex={0}
        >
          {shown?.large}
        </div>
        <div className={css['tools']} onKeyDown={onKeyDown}>
          <button
            type="button"
            disabled={at === 0}
            onClick={() => {
              turn(-1);
            }}
          >
            {labels.back}
          </button>
          <button
            type="button"
            aria-pressed={closer}
            onClick={() => {
              setCloser(!closer);
            }}
          >
            {labels.closer}
          </button>
          <button
            type="button"
            disabled={at === last}
            onClick={() => {
              turn(1);
            }}
          >
            {labels.on}
          </button>
        </div>
      </FullScreen>
    </>
  );
}
