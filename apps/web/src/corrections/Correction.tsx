'use client';

import type { OpenedPlacePage } from '@rodnapamet/contracts';
import { Notice, RibbonLink } from '@rodnapamet/ui';
import { useState } from 'react';
import { NotThere, useOwn, type MissingText } from '../accounts/own.tsx';
import { Done } from '../forms/Done.tsx';
import { filled } from '../forms/filled.ts';
import { useBehindHash, useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import type { ChangesTexts } from './Changes.tsx';
import { CorrectionForm, type CorrectionFormTexts } from './CorrectionForm.tsx';
import { OwnSuggestions, type OwnSuggestionsTexts } from './OwnSuggestions.tsx';
import { isPlaceNumber, type NameWords } from './words.ts';

export interface CorrectionTexts {
  readonly choose: string;
  readonly toChoose: string;
  readonly place: string;
  readonly decide: string;
  readonly done: string;
  readonly form: CorrectionFormTexts;
  readonly changes: ChangesTexts;
  readonly own: OwnSuggestionsTexts;
}

interface About {
  /** Of the API. The first two name the settlement. */
  readonly paths: Readonly<Record<'open' | 'suggest' | 'own', string>>;
  /** Other pages: where one signs in, chooses a place, decides, and reads about a town or a village. */
  readonly pages: Readonly<Record<'home' | 'places' | 'decide' | 'town' | 'village', string>>;
  readonly texts: CorrectionTexts;
  readonly words: NameWords;
  readonly missing: Readonly<Record<MissingText, string>>;
  readonly language: Locale;
}

/** A correction of the page of a place. The address says behind its "#" which place. */
export function Correction(about: About) {
  const id = useBehindHash();
  const works = useWorks();
  if (!works) return null;
  if (!isPlaceNumber(id)) {
    const { pages, texts } = about;
    return (
      <Notice action={<RibbonLink href={pages.places}>{texts.toChoose}</RibbonLink>}>
        {texts.choose}
      </Notice>
    );
  }
  return <OfPlace key={id} id={id} {...about} />;
}

function OfPlace({
  id,
  paths,
  pages,
  texts,
  words,
  missing,
  language,
}: About & { readonly id: string }) {
  const {
    own: page,
    setOwn,
    refresh,
  } = useOwn<OpenedPlacePage>(filled(paths.open, { settlement: id }));
  const [sent, setSent] = useState(0);
  if (typeof page === 'string') {
    return (
      <NotThere reason={page} home={pages.home} onAgain={refresh} texts={missing}>
        {null}
      </NotThere>
    );
  }
  const { name, kind, municipality } = page.place;
  const onStale = () => {
    setOwn('notYou');
  };
  return (
    <>
      <p>
        <a href={`${kind === 'town' ? pages.town : pages.village}/${id}`}>
          {filled(texts.place, { name })}
        </a>
        {municipality !== null && ` (${municipality})`}
      </p>
      {page.canDecide && (
        <p>
          <a href={`${pages.decide}#${id}`}>{texts.decide}</a>
        </p>
      )}
      {sent > 0 && <Done key={`done-${sent}`}>{texts.done}</Done>}
      <CorrectionForm
        key={`form-${sent}`}
        path={filled(paths.suggest, { settlement: id })}
        page={page}
        texts={texts.form}
        words={words}
        onDone={() => {
          setSent(sent + 1);
        }}
        onStale={onStale}
      />
      <OwnSuggestions
        key={`own-${sent}`}
        path={`${paths.own}?settlement=${id}`}
        texts={texts.own}
        changes={texts.changes}
        words={words}
        again={missing.again}
        language={language}
        onStale={onStale}
      />
    </>
  );
}
