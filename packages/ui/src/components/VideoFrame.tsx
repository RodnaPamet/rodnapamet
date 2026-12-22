import type { ComponentProps } from 'react';
import css from './VideoFrame.module.css';

/** A film in the golden frame of the site. */
export function VideoFrame({
  label,
  ...video
}: Omit<ComponentProps<'video'>, 'aria-label' | 'className'> & {
  /** What the film is, for those who cannot see it. */
  readonly label: string;
}) {
  return (
    <video
      controls
      playsInline
      preload="metadata"
      {...video}
      aria-label={label}
      className={css['frame']}
    />
  );
}
