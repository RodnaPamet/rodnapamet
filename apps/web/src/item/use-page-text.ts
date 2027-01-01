import type { PageText } from '@rodnapamet/contracts';
import { useEffect, useState } from 'react';
import { ask } from '../forms/ask.ts';

/** What is written on a page, or "failed" if it did not arrive. Nothing as long as it is on its way. */
export function usePageText(address: string): {
  readonly found: PageText | 'failed' | undefined;
  readonly again: () => void;
} {
  const [found, setFound] = useState<PageText | 'failed'>();
  const [time, setTime] = useState(1);

  useEffect(() => {
    let isGone = false;
    void ask('GET', address).then((answer) => {
      if (!isGone) setFound(answer.outcome === 'done' ? (answer.body as PageText) : 'failed');
    });
    return () => {
      isGone = true;
    };
  }, [address, time]);

  return {
    found,
    again: () => {
      setFound(undefined);
      setTime(time + 1);
    },
  };
}
