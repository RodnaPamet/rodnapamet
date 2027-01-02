'use client';

import { useEffect } from 'react';
import { ask } from '../forms/ask.ts';

/** So long the page has to be in front of somebody before it counts as looked at. */
const A_WHILE = 5000;

/** Tells our server once that somebody has looked at this page, and nothing about who it was. */
export function Visit({ to }: { readonly to: string }) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      clearTimeout(timer);
    };
    const end = () => {
      stop();
      document.removeEventListener('visibilitychange', wait);
    };
    const wait = () => {
      stop();
      if (document.visibilityState !== 'visible') return;
      timer = setTimeout(() => {
        end();
        // If it does not arrive, one visit is missing in a sum. Nobody has to know of that.
        void ask('POST', to);
      }, A_WHILE);
    };
    document.addEventListener('visibilitychange', wait);
    wait();
    return end;
  }, [to]);
  return null;
}
