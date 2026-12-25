import type { ReactNode } from 'react';
import css from './PlaceMap.module.css';

/** The map of a region or a land as a still picture, with those named to whom its data belong. */
export function PlaceMap({
  still,
  label,
  credits,
}: {
  /** The address of the drawing, which tooling/places makes. */
  readonly still: string;
  readonly label: string;
  readonly credits: ReactNode;
}) {
  return (
    <figure className={css['frame']}>
      <img className={css['still']} src={still} alt={label} width={1200} height={800} />
      <figcaption>{credits}</figcaption>
    </figure>
  );
}
