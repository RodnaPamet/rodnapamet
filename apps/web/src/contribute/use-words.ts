import { useCallback, useEffect, useState } from 'react';
import type { Missing } from '../accounts/own.tsx';
import type { Locale } from '../i18n/routing.ts';
import type { TellTexts } from './Tell.tsx';
import type { ofWritings } from './writings.ts';

/** The words for an item. Those for something written come from the server once it is known that it is. */
export function useWords(
  texts: TellTexts,
  isWritten: boolean,
  language: Locale,
): { readonly texts: TellTexts | Missing; readonly again: () => void } {
  const [found, setFound] = useState<typeof ofWritings | Missing>('loading');
  const [time, setTime] = useState(1);
  useEffect(() => {
    if (!isWritten) return;
    import('./writings.ts').then(
      (part) => {
        setFound(() => part.ofWritings);
      },
      () => {
        setFound('notLoaded');
      },
    );
  }, [isWritten, time]);
  const again = useCallback(() => {
    setTime((last) => last + 1);
  }, []);
  if (!isWritten) return { texts, again };
  return { texts: typeof found === 'string' ? found : found(texts, language), again };
}
