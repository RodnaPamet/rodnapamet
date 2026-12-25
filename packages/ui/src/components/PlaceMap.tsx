import type { CSSProperties, ReactNode } from 'react';
import css from './PlaceMap.module.css';

/**
 * The map of a region or a land as a still picture, with those named to whom its data belong. The
 * picture is also the button that opens the large map.
 */
export function PlaceMap({
  still,
  mark,
  label,
  open,
  onOpen,
  problem,
  credits,
}: {
  /** The address of the drawing, which tooling/places makes. */
  readonly still: string;
  /** Where a mark stands, in parts of the width and the height. */
  readonly mark?: { readonly x: number; readonly y: number } | undefined;
  readonly label: string;
  /** What the button says. */
  readonly open: string;
  /** Not there while nothing would happen. */
  readonly onOpen: (() => void) | undefined;
  readonly problem?: string | undefined;
  readonly credits: ReactNode;
}) {
  return (
    <figure className={css['frame']}>
      <button type="button" className={css['still']} disabled={!onOpen} onClick={onOpen}>
        <img src={still} alt={label} width={1200} height={800} />{' '}
        {mark && (
          <span className={css['mark']} style={{ '--x': mark.x, '--y': mark.y } as CSSProperties} />
        )}
        <span className={css['open']}>{open}</span>
      </button>
      {problem !== undefined && <p role="alert">{problem}</p>}
      <figcaption>{credits}</figcaption>
    </figure>
  );
}
