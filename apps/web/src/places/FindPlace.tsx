'use client';

import type { Locale } from '../i18n/routing.ts';
import type { PickerWords } from './picker-words.ts';
import { PlacePicker } from './PlacePicker.tsx';

/** Leads to the page of the place that somebody chose. */
export function FindPlace({
  folders,
  ...picker
}: {
  readonly from: string;
  readonly locale: Locale;
  readonly words: PickerWords;
  /** What stands before the numbers of towns and of villages in their addresses. */
  readonly folders: Readonly<Record<'town' | 'village', string>>;
}) {
  return (
    <PlacePicker
      {...picker}
      onPick={(place) => {
        if (place)
          location.assign(`${folders[place.kind === 'town' ? 'town' : 'village']}/${place.id}`);
      }}
    />
  );
}
