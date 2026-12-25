import { MESSAGES, type Messages } from '../i18n/messages.ts';
import type { Locale } from '../i18n/routing.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

const TITLES = { bg, en };

export type PickerWords = Messages['picker'] &
  Pick<typeof bg, 'kinds' | 'municipality'> & {
    readonly region: string;
    readonly today: Messages['land']['today'];
  };

/** Everything the box for choosing a place says, in the language of the page. */
export function pickerWords(locale: Locale): PickerWords {
  const { picker, region, land } = MESSAGES[locale];
  const { kinds, municipality } = TITLES[locale];
  return {
    ...picker,
    kinds: inLine(kinds),
    municipality: inLine(municipality),
    region: lower(region.title),
    today: inLine(land.today),
  };
}

const lower = (title: string) => title.charAt(0).toLowerCase() + title.slice(1);

/** "Община {name}" begins a line, "община {name}" stands within one. */
const inLine = <Titles extends Readonly<Record<string, string>>>(titles: Titles) =>
  Object.fromEntries(Object.entries(titles).map(([key, title]) => [key, lower(title)])) as Titles;
