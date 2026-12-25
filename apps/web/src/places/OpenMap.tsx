'use client';

import { PlaceMap } from '@rodnapamet/ui';
import { type ComponentProps, useState } from 'react';
import { useWorks } from '../forms/hooks.ts';
import type { MapDialog } from './MapDialog.tsx';

/** The still map, and the large one once somebody wants to see it. */
export function OpenMap({
  still,
  mark,
  words,
  ...large
}: Omit<ComponentProps<typeof MapDialog>, 'onClose'> & {
  readonly still: string;
  readonly mark?: ComponentProps<typeof PlaceMap>['mark'];
  readonly words: {
    readonly open: string;
    readonly opening: string;
    readonly failed: string;
  };
}) {
  const works = useWorks();
  const [state, setState] = useState<'closed' | 'opening' | 'failed' | typeof MapDialog>('closed');
  const Large = typeof state === 'function' ? state : undefined;

  async function open() {
    setState('opening');
    try {
      // It and the library that draws are more than the rest of the page.
      const part = await import('./MapDialog.tsx');
      setState(() => part.MapDialog);
    } catch {
      setState('failed');
    }
  }

  return (
    <>
      <PlaceMap
        still={still}
        mark={mark}
        label={large.label}
        open={state === 'opening' ? words.opening : words.open}
        onOpen={works ? () => void open() : undefined}
        problem={state === 'failed' ? words.failed : undefined}
        credits={large.credits}
      />
      {Large && (
        <Large
          {...large}
          onClose={() => {
            setState('closed');
          }}
        />
      )}
    </>
  );
}
