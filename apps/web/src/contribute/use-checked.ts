import type { OwnItemPage } from '@rodnapamet/contracts';
import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { Missing } from '../accounts/own.tsx';
import { ask } from '../forms/ask.ts';

/** The first time that we ask whether a file is checked by now, in milliseconds. Each further time is twice as long. */
const SOON = 3000;
const SELDOM = 30_000;

/**
 * Asks for the files of an item again while we check some of them, because that takes only moments. The answer asks for
 * them, and for who has agreed to a recording, at once.
 */
export function useChecked(
  path: string,
  own: OwnItemPage | Missing,
  setOwn: Dispatch<SetStateAction<OwnItemPage | Missing>>,
): () => Promise<void> {
  const [times, setTimes] = useState(0);
  const waits = typeof own === 'object' && own.files.some(({ state }) => state === 'arrived');
  const look = useCallback(async () => {
    const answer = await ask('GET', path);
    if (answer.outcome !== 'done') return;
    const { files, interview } = answer.body as OwnItemPage;
    // Nothing else of it, because somebody may be answering a question at this moment.
    setOwn((last) => (typeof last === 'object' ? { ...last, files, interview } : last));
  }, [path, setOwn]);
  useEffect(() => {
    if (!waits) return undefined;
    const timer = setTimeout(
      () => {
        void look().then(() => {
          setTimes((last) => last + 1);
        });
      },
      Math.min(SOON * 2 ** times, SELDOM),
    );
    return () => {
      clearTimeout(timer);
    };
  }, [waits, times, look]);
  return look;
}
