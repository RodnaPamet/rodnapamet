'use client';

import { POSITIONS } from '@rodnapamet/domain';
import { FormColumn, Lead, RibbonButton, TextButton, TextField } from '@rodnapamet/ui';
import type { ReactNode } from 'react';

/** A key changes something by one hundredth of the picture. */
const STEP = POSITIONS / 100;

/** One function for all of them, so that nothing takes the focus a second time. */
const takeFocus = (sentence: HTMLElement | null) => {
  sentence?.focus();
};

export interface Slider {
  readonly label: string;
  readonly value: number;
  readonly min?: number;
  readonly max?: number;
  readonly onMove: (value: number) => void;
}

/** Something that gets its place in the picture. */
export interface Placed {
  readonly name: string;
  readonly sliders: readonly Slider[];
  readonly ready: string;
  readonly onReady: () => void;
  readonly remove: string;
  /** Nothing while it is nowhere. */
  readonly onRemove: (() => void) | undefined;
}

/**
 * The picture, and around it what to touch in it. Whoever cannot touch it moves things with the arrow keys, or with
 * a finger that need not be steady.
 */
export function Placing({
  sentence,
  isCalled,
  placed,
  children,
}: {
  /** Says what to touch. Nothing while there is nothing to touch. */
  readonly sentence: string | undefined;
  /** Whether a button has led here, so that whoever does not see the picture has to be told. */
  readonly isCalled: boolean;
  /** Nothing while nothing gets its place. The picture stays the same one then. */
  readonly placed: Placed | undefined;
  /** The picture. */
  readonly children: ReactNode;
}) {
  return (
    <>
      {sentence !== undefined && (
        <Lead key={placed?.name} tabIndex={-1} ref={isCalled ? takeFocus : undefined}>
          {sentence}
        </Lead>
      )}
      {children}
      {placed && <Sliders {...placed} />}
    </>
  );
}

function Sliders({ name, sliders, ready, onReady, remove, onRemove }: Placed) {
  return (
    <FormColumn
      aria-label={name}
      onSubmit={(event) => {
        event.preventDefault();
        onReady();
      }}
    >
      {sliders.map(({ label, value, min = 0, max = POSITIONS, onMove }) => (
        <TextField
          key={label}
          {...{ type: 'range', min, max, step: STEP, label, value }}
          onChange={(event) => {
            onMove(event.currentTarget.valueAsNumber);
          }}
        />
      ))}
      <RibbonButton type="submit">{ready}</RibbonButton>
      {onRemove && <TextButton onClick={onRemove}>{remove}</TextButton>}
    </FormColumn>
  );
}
