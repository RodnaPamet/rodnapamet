'use client';

import type { HiddenPlace } from '@rodnapamet/domain';
import { TextButton } from '@rodnapamet/ui';
import type { RefObject } from 'react';
import css from '../accounts/Devices.module.css';
import { filled } from '../forms/filled.ts';

/** What is covered in the picture above, with a button for each place, for whoever cannot touch the picture. */
export function Veils({
  veils,
  adder,
  onMove,
  onAdd,
  texts,
}: {
  readonly veils: readonly HiddenPlace[];
  /** The button that covers one more. */
  readonly adder: RefObject<HTMLButtonElement | null>;
  readonly onMove: (place: number, button: HTMLElement) => void;
  readonly onAdd: (button: HTMLElement) => void;
  readonly texts: Readonly<Record<'list' | 'none' | 'one' | 'change' | 'add', string>>;
}) {
  return (
    <>
      {veils.length === 0 ? (
        <p>{texts.none}</p>
      ) : (
        <ul className={css['devices']} aria-label={texts.list}>
          {veils.map((_, place) => (
            <li key={place}>
              <b>{filled(texts.one, { number: place + 1 })}</b>
              <TextButton
                onClick={(event) => {
                  onMove(place, event.currentTarget);
                }}
              >
                {filled(texts.change, { number: place + 1 })}
              </TextButton>
            </li>
          ))}
        </ul>
      )}
      <TextButton
        ref={adder}
        name="hidden"
        onClick={(event) => {
          onAdd(event.currentTarget);
        }}
      >
        {texts.add}
      </TextButton>
    </>
  );
}
