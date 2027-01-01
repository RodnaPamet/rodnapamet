'use client';

import { useEffect, useRef, type MouseEvent } from 'react';

/** Asks before something that somebody has written is lost, together with the page on which it stands. */
export function useUnsent(question: string) {
  const isThere = useRef(false);
  useEffect(() => {
    const keep = (event: BeforeUnloadEvent) => {
      // The browser asks in its own words.
      if (isThere.current) event.preventDefault();
    };
    window.addEventListener('beforeunload', keep);
    return () => {
      window.removeEventListener('beforeunload', keep);
    };
  }, []);
  return {
    remember: () => {
      isThere.current = true;
    },
    forget: () => {
      isThere.current = false;
    },
    /** For a link that stays on this page and shows something else there. */
    ask: (event: MouseEvent) => {
      if (isThere.current && !window.confirm(question)) event.preventDefault();
    },
  };
}
