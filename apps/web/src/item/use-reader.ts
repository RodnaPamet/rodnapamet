'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import type { Reading } from './Reading.tsx';

/** What is quicker than this needs no word. */
const PATIENCE = 400;

/**
 * The reader, once somebody wants to look closer: together with its styles it is more than all else that only this
 * page needs. And the news about it. If it does not come, "onFailed" closes what can not be shown, and the next click
 * tries again.
 */
export function useReader(isWanted: boolean, onFailed: () => void) {
  const [reader, setReader] = useState<typeof Reading>();
  const [news, setNews] = useState<'opening' | 'failedToOpen'>();
  const fail = useEffectEvent(() => {
    setNews('failedToOpen');
    onFailed();
  });
  const isMissing = isWanted && !reader;

  useEffect(() => {
    if (!isMissing) return;
    const slow = setTimeout(() => {
      setNews('opening');
    }, PATIENCE);
    void import('./Reading.tsx')
      .then((part) => {
        setReader(() => part.Reading);
        setNews(undefined);
      }, fail)
      .finally(() => {
        clearTimeout(slow);
      });
  }, [isMissing]);

  return [reader, news] as const;
}
