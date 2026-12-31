'use client';

import { POSITIONS } from '@rodnapamet/domain';
import { FormColumn, RibbonButton, TextButton, TextField } from '@rodnapamet/ui';
import type { ReactNode } from 'react';
import { filled } from '../../forms/filled.ts';
import type { Spot } from '../spot.ts';
import css from '../Tell.module.css';

export type PointerTexts = Readonly<
  Record<'touch' | 'across' | 'down' | 'unmark' | 'ready', string>
>;

/** A key moves the mark by one hundredth of the picture. */
const STEP = POSITIONS / 100;

/** One function for all of them, so that nothing takes the focus a second time. */
const takeFocus = (sentence: HTMLElement | null) => {
  sentence?.focus();
};

/** Somebody whose place in the picture is asked for. */
export interface Pointed {
  readonly name: string;
  readonly spot: Spot | null;
  readonly onSpot: (spot: Spot | null) => void;
  readonly onReady: () => void;
}

/**
 * The picture, and around it whom to touch in it. Whoever cannot touch it moves the mark with the arrow
 * keys, or with a finger that need not be steady.
 */
export function Pointer({
  pointed,
  texts,
  children,
}: {
  /** Nothing while nobody is asked for. The picture stays the same one then. */
  readonly pointed: Pointed | undefined;
  readonly texts: PointerTexts;
  /** The picture. */
  readonly children: ReactNode;
}) {
  return (
    <>
      {pointed && (
        <p className={css['touch']} tabIndex={-1} ref={takeFocus}>
          {filled(texts.touch, { name: pointed.name })}
        </p>
      )}
      {children}
      {pointed && <Ways {...pointed} texts={texts} />}
    </>
  );
}

function Ways({ name, spot, texts, onSpot, onReady }: Pointed & { readonly texts: PointerTexts }) {
  const { x, y } = spot ?? { x: POSITIONS / 2, y: POSITIONS / 2 };
  const way = { type: 'range', min: 0, max: POSITIONS, step: STEP } as const;
  return (
    <FormColumn
      aria-label={name}
      onSubmit={(event) => {
        event.preventDefault();
        onReady();
      }}
    >
      <TextField
        {...way}
        label={texts.across}
        value={x}
        onChange={(event) => {
          onSpot({ x: event.currentTarget.valueAsNumber, y });
        }}
      />
      <TextField
        {...way}
        label={texts.down}
        value={y}
        onChange={(event) => {
          onSpot({ x, y: event.currentTarget.valueAsNumber });
        }}
      />
      <RibbonButton type="submit">{texts.ready}</RibbonButton>
      {spot && (
        <TextButton
          onClick={() => {
            onSpot(null);
          }}
        >
          {texts.unmark}
        </TextButton>
      )}
    </FormColumn>
  );
}
