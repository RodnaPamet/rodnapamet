'use client';

import type { OwnMissingPlaces } from '@rodnapamet/contracts';
import { useState } from 'react';
import { NotThere, useOwn, type MissingText } from '../accounts/own.tsx';
import { Done } from '../forms/Done.tsx';
import { useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import type { PickerWords } from '../places/picker-words.ts';
import type { PlacePages } from '../stewards/Yours.tsx';
import { TellForm, type TellTexts } from './TellForm.tsx';
import { Told, type ToldTexts } from './Told.tsx';

interface About {
  /** Of the API: what this member has told, telling, and finding the nearest place. */
  readonly paths: Readonly<Record<'own' | 'tell' | 'search', string>>;
  readonly pages: PlacePages & { readonly home: string };
  readonly texts: {
    readonly form: TellTexts & { readonly done: string };
    readonly told: ToldTexts;
  };
  readonly words: PickerWords;
  readonly missing: Readonly<Record<MissingText, string>>;
  readonly locale: Locale;
}

/** The places that our list does not have: a member tells of one and reads our answers. */
export function Missing(about: About) {
  const works = useWorks();
  if (!works) return null;
  return <OfMember {...about} />;
}

function OfMember({ paths, pages, texts, words, missing, locale }: About) {
  const { own, setOwn, refresh } = useOwn<OwnMissingPlaces>(paths.own);
  /** Counts the places told of on this visit. */
  const [told, setTold] = useState(0);
  if (typeof own === 'string') {
    return (
      <NotThere reason={own} home={pages.home} onAgain={refresh} texts={missing}>
        {null}
      </NotThere>
    );
  }
  return (
    <>
      {told > 0 && <Done key={told}>{texts.form.done}</Done>}
      <TellForm
        // An empty form for the next place.
        key={`form ${String(told)}`}
        paths={paths}
        texts={texts.form}
        words={words}
        locale={locale}
        onSent={() => {
          setTold(told + 1);
          refresh();
        }}
        onStale={() => {
          setOwn('notYou');
        }}
      />
      <Told places={own.places} pages={pages} texts={texts.told} language={locale} />
    </>
  );
}
