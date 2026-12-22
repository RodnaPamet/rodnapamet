'use client';

import { PhotoSection } from '@rodnapamet/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { preload } from 'react-dom';
import css from './Meadow.module.css';

/** The meadow that opens the home page. It stands still for those who asked for less motion or data. */
export function Meadow({
  film,
  still,
  pauseLabel,
  playLabel,
  children,
}: {
  readonly film: string;
  /** What everybody sees first, and all that people see who want rest. */
  readonly still: string;
  readonly pauseLabel: string;
  readonly playLabel: string;
  readonly children: ReactNode;
}) {
  preload(still, { as: 'image', fetchPriority: 'high' });
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const play = () => {
    // A browser may refuse, for example to save the battery. The picture then stays still.
    video.current?.play().catch(() => undefined);
  };

  useEffect(() => {
    if (!wantsRest()) play();
  }, []);

  return (
    <PhotoSection
      size="screen"
      backdrop={
        <video
          ref={video}
          className={css['film']}
          src={film}
          poster={still}
          muted
          loop
          playsInline
          preload="none"
          aria-hidden="true"
          tabIndex={-1}
          onPlay={() => {
            setPlaying(true);
          }}
          onPause={() => {
            setPlaying(false);
          }}
        />
      }
    >
      {children}
      <button
        type="button"
        className={css['motion']}
        aria-label={playing ? pauseLabel : playLabel}
        onClick={() => {
          if (playing) video.current?.pause();
          else play();
        }}
      >
        <svg viewBox="0 0 10 10" width="14" height="14" aria-hidden="true">
          <path d={playing ? 'M1 0h3v10H1zM6 0h3v10H6z' : 'M1 0l9 5-9 5z'} fill="currentColor" />
        </svg>
      </button>
    </PhotoSection>
  );
}

function wantsRest(): boolean {
  const { connection } = navigator as { connection?: { saveData?: boolean } };
  return (
    connection?.saveData === true || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}
