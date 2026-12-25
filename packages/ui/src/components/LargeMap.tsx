'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type DrawnMap, drawMap, type MapContent } from '../map/draw.ts';
import css from './LargeMap.module.css';

export interface LargeMapWords {
  /** What the map is called for those who can not see it. */
  readonly label: string;
  readonly opening: string;
  /** Says also where else the same can be found. */
  readonly failed: string;
  readonly closer: string;
  readonly farther: string;
}

/** The map that one can move, for a wide dialog. Everything on it must also be a list elsewhere. */
export function LargeMap({
  tiles,
  content,
  words,
  picked,
  onPick,
  credits,
  children,
}: {
  /** Where our tiles lie on this server, with {z}, {x} and {y} in it. */
  readonly tiles: string;
  /** Always the same promise, because the map is drawn once. */
  readonly content: Promise<MapContent>;
  readonly words: LargeMapWords;
  /** The place that wears a ring. */
  readonly picked: string | undefined;
  readonly onPick: (id: string | undefined) => void;
  readonly credits: ReactNode;
  /** What there is to say about the place that was picked. */
  readonly children?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<DrawnMap | 'opening' | 'failed'>('opening');
  const drawn = typeof map === 'object' ? map : undefined;
  const { label } = words;

  useEffect(() => {
    const { current } = box;
    if (!current) return;
    let isGone = false;
    let remove = () => {
      isGone = true;
    };
    drawMap({ box: current, tiles, label, content, onPick }).then(
      (ready) => {
        if (isGone) {
          ready.remove();
          return;
        }
        ({ remove } = ready);
        setMap(ready);
      },
      () => {
        setMap('failed');
      },
    );
    return () => {
      remove();
    };
  }, [tiles, label, content, onPick]);

  useEffect(() => {
    drawn?.pick(picked);
  }, [drawn, picked]);

  return (
    <>
      <div className={css['stage']}>
        <div ref={box} className={css['map']} />
        <p role="status" className={css['status']}>
          {map === 'opening' && words.opening}
          {map === 'failed' && words.failed}
        </p>
        {children !== undefined && <div className={css['card']}>{children}</div>}
      </div>
      <div className={css['below']}>
        <div className={css['tools']}>
          <button type="button" disabled={!drawn} onClick={drawn?.closer}>
            {words.closer}
          </button>
          <button type="button" disabled={!drawn} onClick={drawn?.farther}>
            {words.farther}
          </button>
        </div>
        <p>{credits}</p>
      </div>
    </>
  );
}
