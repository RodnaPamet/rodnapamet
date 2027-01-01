import type { Missing } from '../accounts/own.tsx';
import type { Locale } from '../i18n/routing.ts';
import type { TellTexts } from './Tell.tsx';
import { useLater } from './use-later.ts';

const writings = () => import('./writings.ts');

/** The words for an item. Those for something written come from the server once it is known that it is. */
export function useWords(
  texts: TellTexts,
  isWritten: boolean,
  language: Locale,
): { readonly texts: TellTexts | Missing; readonly again: () => void } {
  const { part, again } = useLater(writings, isWritten);
  if (!isWritten) return { texts, again };
  return { texts: typeof part === 'string' ? part : part.ofWritings(texts, language), again };
}
