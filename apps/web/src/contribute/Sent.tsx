'use client';

import { TextButton } from '@rodnapamet/ui';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Sure } from '../accounts/Sure.tsx';
import { Unconfirmed } from './unconfirmed/Unconfirmed.tsx';

export type SentTexts = Readonly<
  Record<'title' | 'back' | 'backHow' | 'remove' | 'removeSure' | 'failed', string>
>;

/** Of an item that is with us: what happens to it now, whom it does not name yet, and the way to change it once more. */
export function Sent({
  item,
  language,
  path,
  texts,
  onChanged,
  children,
}: ComponentProps<typeof Unconfirmed> & {
  /** Which takes it back. */
  readonly path: string;
  readonly texts: SentTexts;
  readonly onChanged: () => void;
  readonly children: ReactNode;
}) {
  return (
    <>
      <h2>{texts.title}</h2>
      <p>{children}</p>
      <Unconfirmed {...{ item, language }} />
      <Sure
        method="POST"
        path={path}
        how={texts.backHow}
        button={texts.back}
        failed={texts.failed}
        onDone={onChanged}
        onStale={onChanged}
      />
    </>
  );
}

/** Deletes an item for good, after one more question. */
export function Remove({
  path,
  texts,
  onRemoved,
  onStale,
}: {
  readonly path: string;
  readonly texts: SentTexts;
  readonly onRemoved: () => void;
  readonly onStale: () => void;
}) {
  const [isAsked, setIsAsked] = useState(false);
  if (!isAsked) {
    return (
      <TextButton
        onClick={() => {
          setIsAsked(true);
        }}
      >
        {texts.remove}
      </TextButton>
    );
  }
  return (
    <Sure
      method="DELETE"
      path={path}
      how={texts.removeSure}
      button={texts.remove}
      failed={texts.failed}
      onDone={onRemoved}
      onStale={onStale}
    />
  );
}
