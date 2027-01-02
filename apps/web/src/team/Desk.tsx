'use client';

import { Notice, TextButton } from '@rodnapamet/ui';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { takeFocus } from '../forms/focus.ts';
import { Open } from './Open.tsx';

/** A button that opens one of them. The name says which one it is, for whoever hears it. */
export type Opener = (id: string, name: string) => ReactNode;

/** A list of what waits for us. What somebody opens takes its place, until it is decided or closed again. */
export function Desk({
  path,
  texts,
  onStale,
  list,
  children,
}: {
  /** Where one of them is opened, with "{id}" in it. */
  readonly path: string;
  readonly texts: ComponentProps<typeof Open>['texts'] & Readonly<Record<'all' | 'open', string>>;
  readonly onStale: () => void;
  readonly list: (open: Opener) => ReactNode;
  /** What was opened, in the shape of its contract. Once it is decided, the list comes back with the words about it. */
  readonly children: (opened: object, onDone: (words: string) => void) => ReactNode;
}) {
  const [opened, setOpened] = useState<object>();
  const [said, setSaid] = useState<string>();
  const [place, setPlace] = useState<HTMLElement | null>(null);

  const show = (one: object | undefined, words?: string) => {
    flushSync(() => {
      setOpened(one);
    });
    // The button that asked for this goes away, and the focus would go with it.
    takeFocus(place);
    setSaid(words);
  };
  return (
    <div ref={setPlace} tabIndex={-1}>
      {opened ? (
        <>
          <p>
            <TextButton
              onClick={() => {
                show(undefined);
              }}
            >
              {texts.all}
            </TextButton>
          </p>
          {children(opened, (words) => {
            show(undefined, words);
          })}
        </>
      ) : (
        list((id, name) => (
          <Open
            {...{ path, id, name, texts, onStale }}
            onOpened={(one) => {
              show(one as object);
            }}
          >
            {texts.open}
          </Open>
        ))
      )}
      <Notice>{said}</Notice>
    </div>
  );
}
