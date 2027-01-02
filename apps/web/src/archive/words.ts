import { MESSAGES, type Messages } from '../i18n/messages.ts';
import type { Locale } from '../i18n/routing.ts';

export type SearchWords = Messages['archive']['search'] &
  Pick<Messages['item']['find'], 'action' | 'loading' | 'notLoaded'> & {
    readonly again: string;
    readonly browse: Messages['archive']['browse'];
    readonly forms: Messages['archive']['forms'];
    readonly dates: Messages['tell']['dates'];
  };

/** Everything that the search of the archive says, in the language of the page. */
export function searchWords(locale: Locale): SearchWords {
  const { archive, item, tell } = MESSAGES[locale];
  const { action, loading, notLoaded } = item.find;
  return {
    ...archive.search,
    ...{ browse: archive.browse, forms: archive.forms },
    ...{ action, loading, notLoaded, again: item.reader.again, dates: tell.dates },
  };
}
