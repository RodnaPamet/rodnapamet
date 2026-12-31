'use client';

import { POSITIONS } from '@rodnapamet/domain';
import type { Spot } from './spot.ts';
import css from './Tell.module.css';

/** A photograph of ours, with a number on everybody whose place in it is known. */
export function Picture({
  src,
  alt,
  marks,
  onPoint,
}: {
  readonly src: string;
  readonly alt: string;
  /** Nothing for somebody whose place is not known. They keep their number. */
  readonly marks: readonly (Spot | null)[];
  /** Hears where somebody touches the picture. */
  readonly onPoint?: ((spot: Spot) => void) | undefined;
}) {
  return (
    <div
      className={css['frame']}
      data-pointing={onPoint && 'yes'}
      onClick={(event) => {
        const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
        onPoint?.({
          x: thousandth((event.clientX - left) / width),
          y: thousandth((event.clientY - top) / height),
        });
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- Our copies have the right size already, and only the browser of the member may ask for them. */}
      <img className={css['photo']} src={src} alt={alt} />
      <svg className={css['marks']} aria-hidden="true">
        {marks.map(
          (spot, place) =>
            spot && (
              <g key={place}>
                <circle cx={percent(spot.x)} cy={percent(spot.y)} r="14" />
                <text x={percent(spot.x)} y={percent(spot.y)} dy="6">
                  {place + 1}
                </text>
              </g>
            ),
        )}
      </svg>
    </div>
  );
}

const thousandth = (part: number): number => Math.round(Math.min(Math.max(part, 0), 1) * POSITIONS);

const percent = (thousandths: number): string => `${String((thousandths / POSITIONS) * 100)}%`;
