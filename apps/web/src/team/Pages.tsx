'use client';

import { Alert, Loading, TextButton } from '@rodnapamet/ui';
import { useEffect, useEffectEvent, useState } from 'react';
import { ask } from '../forms/ask.ts';

interface Part {
  /** From where the list goes on: null at its end. */
  readonly next: string | number | null;
}

interface Pages<SomePart extends Part> {
  readonly parts: readonly SomePart[];
  readonly state: 'loading' | 'resting' | 'failed';
  readonly goOn: () => void;
}

/** A long list that the server gives in parts, the first of them at once. The address has its "?" already. */
export function usePages<SomePart extends Part>(
  path: string,
  onStale: () => void,
  /** What the server calls the place from where the list goes on. */
  from = 'after',
): Pages<SomePart> {
  const [parts, setParts] = useState<readonly SomePart[]>([]);
  const [state, setState] = useState<'loading' | 'resting' | 'failed'>('loading');
  /** Counted, so that one can ask for the same part again. */
  const [asked, setAsked] = useState({ time: 1, after: undefined as string | number | undefined });

  const becameStale = useEffectEvent(onStale);

  useEffect(() => {
    let isGone = false;
    const { after } = asked;
    void ask('GET', after === undefined ? path : `${path}&${from}=${after}`).then((answer) => {
      if (isGone) return;
      if (answer.outcome === 'done') {
        const more = answer.body as SomePart;
        setParts((all) => [...all, more]);
        setState('resting');
      } else {
        setState('failed');
        if (answer.outcome === 'notYou') becameStale();
      }
    });
    return () => {
      isGone = true;
    };
  }, [path, from, asked]);

  const goOn = () => {
    setState('loading');
    setAsked(({ time }) => ({ time: time + 1, after: parts.at(-1)?.next ?? undefined }));
  };
  return { parts, state, goOn };
}

/** What stands below such a list: that it loads or could not be read, or a button for the next part. */
export function Rest({
  of: { parts, state, goOn },
  texts,
  again,
}: {
  readonly of: Pages<Part>;
  readonly texts: Readonly<Record<'loading' | 'notLoaded' | 'more', string>>;
  readonly again: string;
}) {
  if (state === 'loading') return <Loading label={texts.loading} />;
  if (state === 'failed') {
    return (
      <>
        <Alert tone="error">{texts.notLoaded}</Alert>
        <TextButton onClick={goOn}>{again}</TextButton>
      </>
    );
  }
  return parts.at(-1)?.next ? <TextButton onClick={goOn}>{texts.more}</TextButton> : null;
}
