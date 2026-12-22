'use client';

import { useEffect, useMemo, useRef } from 'react';
import css from './FamilyTree.module.css';
import {
  CARD,
  intoView,
  linesOf,
  sizeOf,
  type TreeFamily,
  type TreePerson,
} from '../tree-lines.ts';

/**
 * People as cards on the sheet, joined by lines. Where each card lies is decided elsewhere; this
 * only draws. The lines are for the eye: who belongs to whom is also said in words by the side.
 */
export function FamilyTree({
  label,
  people,
  families,
  chosen,
  onChoose,
  scale = 1,
}: {
  readonly label: string;
  readonly people: readonly TreePerson[];
  readonly families: readonly TreeFamily[];
  readonly chosen?: string | undefined;
  readonly onChoose: (id: string) => void;
  /** 1 is the size at which the cards are easy to read. */
  readonly scale?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  // Two numbers, so that nothing moves when a page draws the same people again.
  const place = people.find(({ id }) => id === chosen)?.at;
  const x = place?.x;
  const y = place?.y;
  useEffect(() => {
    if (box.current && x !== undefined && y !== undefined) show(box.current, { x, y }, scale);
  }, [x, y, scale]);

  const { width, height } = sizeOf(people);
  const lines = useMemo(() => linesOf(people, families), [people, families]);
  return (
    <div ref={box} className={css['window']} role="region" aria-label={label} tabIndex={0}>
      <div className={css['plane']} style={{ width: width * scale, height: height * scale }}>
        <div style={{ width, height, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
          <svg width={width} height={height} aria-hidden="true">
            {lines.map((line) => (
              <path key={line} d={line} />
            ))}
          </svg>
          {people.map(({ id, name, about, branch, at }) => (
            <button
              type="button"
              key={id}
              className={`${css['card']} ${css[branch]}`}
              style={{ left: at.x, top: at.y, width: CARD.width, height: CARD.height }}
              aria-pressed={id === chosen}
              onClick={() => {
                onChoose(id);
              }}
            >
              <b>{name}</b>
              {about}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Whoever is chosen must not stand beside the window, above all on a phone. */
function show(box: HTMLElement, { x, y }: TreePerson['at'], scale: number) {
  box.scrollLeft = intoView(
    { from: x * scale, size: CARD.width * scale },
    { from: box.scrollLeft, size: box.clientWidth },
  );
  box.scrollTop = intoView(
    { from: y * scale, size: CARD.height * scale },
    { from: box.scrollTop, size: box.clientHeight },
  );
}
