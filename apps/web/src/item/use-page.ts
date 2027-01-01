'use client';

import { useEffect, useRef, useState } from 'react';
import { useBehindHash } from '../forms/hooks.ts';

/** Safari refuses to write the address more often than a hundred times in thirty seconds. */
const QUIET = 250;

/** "p12" is the twelfth page, so that one can send somebody exactly there. */
const pageIn = (behind: string, count: number): number | undefined => {
  const page = Number(/^p(\d{1,7})$/u.exec(behind)?.[1]);
  return page >= 1 && page <= count ? page : undefined;
};

/** Which page is open, if any, and the way to another. The address follows, and "back" closes the last one. */
export function usePage(count: number) {
  const behind = useBehindHash();
  /** What was turned to since the address changed the last time. */
  const [turned, setTurned] = useState<{ readonly since: string; readonly page?: number }>();
  const isOurs = useRef(false);
  const writing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const at = turned?.since === behind ? turned.page : pageIn(behind, count);

  useEffect(
    () => () => {
      // The address is that of another page by then, which may be one with pictures too.
      clearTimeout(writing.current);
    },
    [],
  );

  const turnTo = (page: number | undefined) => {
    clearTimeout(writing.current);
    if (page === at) return;
    if (at === undefined) {
      isOurs.current = true;
      location.hash = `#p${String(page)}`;
    } else if (page !== undefined) {
      setTurned({ since: behind, page });
      writing.current = setTimeout(() => {
        // Somebody may have gone back meanwhile.
        if (pageIn(location.hash.slice(1), count)) {
          history.replaceState(null, '', `#p${String(page)}`);
        }
      }, QUIET);
    } else {
      setTurned({ since: '' });
      // Whoever came with a link to this page has nothing of ours to go back to.
      if (isOurs.current) history.back();
      else history.replaceState(null, '', location.pathname + location.search);
      isOurs.current = false;
    }
  };
  return [at, turnTo] as const;
}
