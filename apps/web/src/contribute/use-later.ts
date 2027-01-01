import { useCallback, useEffect, useState } from 'react';
import type { Missing } from '../accounts/own.tsx';

/**
 * A part of the page that comes from the server only once it is wanted.
 *
 * @param load always the same function, such as one outside the component
 */
export function useLater<Part extends object>(
  load: () => Promise<Part>,
  isWanted: boolean,
): { readonly part: Part | Missing; readonly again: () => void } {
  const [part, setPart] = useState<Part | Missing>('loading');
  const [time, setTime] = useState(1);
  useEffect(() => {
    if (!isWanted) return;
    load().then(setPart, () => {
      setPart('notLoaded');
    });
  }, [load, isWanted, time]);
  const again = useCallback(() => {
    setTime((last) => last + 1);
  }, []);
  return { part, again };
}
