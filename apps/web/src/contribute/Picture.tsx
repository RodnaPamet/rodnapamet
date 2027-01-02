'use client';

import { POSITIONS, type HiddenPlace } from '@rodnapamet/domain';
import type { Spot } from './spot.ts';

const NOBODY: readonly HiddenPlace[] = [];
const WHITE = 'var(--rp-colour-white)';
/* Styles of its own, because the page of an item loads this only for whoever wants it, and would load a file with it. */
const FRAME = { position: 'relative', width: 'fit-content', margin: '0 auto' } as const;
/* The marks measure from the edges of the frame, so nothing may be under the picture. */
const PHOTO = { display: 'block', maxHeight: '60vh' } as const;
const MARKS = { position: 'absolute', inset: 0 } as const;

/** A photograph of ours, with a number on everybody whose place in it is known, and a veil over what is hidden. */
export function Picture({
  src,
  alt,
  marks,
  veils = NOBODY,
  chosen,
  onPoint,
  onVeil,
}: {
  readonly src: string;
  readonly alt: string;
  /** Nothing for somebody whose place is not known. They keep their number. */
  readonly marks: readonly (Spot | null)[];
  readonly veils?: readonly HiddenPlace[];
  /** The veil that is being placed. */
  readonly chosen?: number | undefined;
  /** Hears where somebody touches the picture. */
  readonly onPoint?: ((spot: Spot) => void) | undefined;
  /** Hears which veil somebody touches. */
  readonly onVeil?: ((place: number) => void) | undefined;
}) {
  return (
    <div
      style={onPoint ? { ...FRAME, cursor: 'crosshair' } : FRAME}
      onClick={(event) => {
        const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
        onPoint?.({
          x: thousandth((event.clientX - left) / width),
          y: thousandth((event.clientY - top) / height),
        });
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- Our copies have the right size already, and only the browser of the member may ask for them. */}
      <img style={PHOTO} src={src} alt={alt} />
      <svg
        {...{ width: '100%', height: '100%', fill: WHITE, stroke: WHITE, strokeWidth: '2' }}
        style={MARKS}
        pointerEvents="none"
        aria-hidden="true"
      >
        {veils.map(({ x, y, radius }, place) => (
          // In it the longer side of the picture is as long as all positions, which is how a radius is measured.
          <svg
            key={place}
            {...{ x: percent(x), y: percent(y), width: '100%', height: '100%' }}
            {...{ overflow: 'visible', preserveAspectRatio: 'xMinYMin slice' }}
            viewBox={`0 0 ${String(POSITIONS)} ${String(POSITIONS)}`}
          >
            <circle
              fill="var(--rp-colour-ink)"
              {...(place === chosen
                ? { fillOpacity: '0.3', strokeWidth: '4' }
                : { fillOpacity: '0.6' })}
              {...(onVeil && { cursor: 'pointer', pointerEvents: 'auto' })}
              r={radius}
              vectorEffect="non-scaling-stroke"
              onClick={(event) => {
                if (!onVeil) return;
                event.stopPropagation();
                onVeil(place);
              }}
            />
          </svg>
        ))}
        {marks.map(
          (spot, place) =>
            spot && (
              <g key={place}>
                <circle
                  {...{ cx: percent(spot.x), cy: percent(spot.y), r: '14' }}
                  fill="var(--rp-colour-red)"
                />
                <text
                  {...{ x: percent(spot.x), y: percent(spot.y), dy: '6' }}
                  {...{ textAnchor: 'middle', stroke: 'none' }}
                >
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
