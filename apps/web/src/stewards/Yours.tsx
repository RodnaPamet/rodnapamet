'use client';

import type { OwnStewardships } from '@rodnapamet/contracts';
import { Dialog, TextButton } from '@rodnapamet/ui';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import css from '../accounts/Devices.module.css';
import { withDay } from '../accounts/day.ts';
import { Sure } from '../accounts/Sure.tsx';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/routing.ts';

type Stewardship = OwnStewardships['stewardships'][number];
type Change = 'hide' | 'leave';

export interface YoursTexts extends Readonly<
  Record<'title' | 'since' | 'shownAs' | 'notShown' | 'corrections' | 'close' | 'failed', string>
> {
  readonly hide: Readonly<Record<'button' | 'how' | 'done', string>>;
  readonly leave: Readonly<Record<'button' | 'how' | 'done', string>>;
}

/** The pages about a town and about a village, without the number of the place. */
export type PlacePages = Readonly<Record<'town' | 'village', string>>;

export function PlaceName(place: Parameters<typeof PlaceLink>[0]) {
  return (
    <b>
      <PlaceLink {...place} />
    </b>
  );
}

/** The same in the middle of a sentence. */
export function PlaceLink({
  of: { id, name, kind, municipality },
  pages,
}: {
  readonly of: Stewardship['place'];
  readonly pages: PlacePages;
}) {
  return (
    <>
      <a href={`${kind === 'town' ? pages.town : pages.village}/${id}`}>{name}</a>
      {municipality !== null && ` (${municipality})`}
    </>
  );
}

/** The places that somebody looks after, and how they stop. */
export function Yours({
  stewardships,
  paths,
  pages,
  texts,
  language,
  onDone,
  onStale,
}: {
  readonly stewardships: readonly Stewardship[];
  /** Of the API. They name the stewardship. */
  readonly paths: Readonly<Record<Change, string>>;
  readonly pages: PlacePages & { readonly corrections: string };
  readonly texts: YoursTexts;
  readonly language: Locale;
  readonly onDone: (words: string) => void;
  readonly onStale: () => void;
}) {
  const [step, setStep] = useState<{ readonly change: Change; readonly of: Stewardship }>();
  // A dialog that closes gives the focus back to the button that has opened it. Only then may it move on.
  const close = () => {
    flushSync(() => {
      setStep(undefined);
    });
  };
  const button = (change: Change, of: Stewardship) => (
    <TextButton
      aria-label={`${texts[change].button}: ${of.place.name}`}
      onClick={() => {
        setStep({ change, of });
      }}
    >
      {texts[change].button}
    </TextButton>
  );
  if (stewardships.length === 0) return null;
  return (
    <section>
      <h2>{texts.title}</h2>
      <ul className={css['devices']}>
        {stewardships.map((one) => (
          <li key={one.id}>
            <div>
              <PlaceName of={one.place} pages={pages} />
              <span>{withDay(texts.since, one.since, language)}</span>
              <span>
                {one.shownAs === null
                  ? texts.notShown
                  : filled(texts.shownAs, { name: one.shownAs })}
              </span>
              <a href={`${pages.corrections}#${one.place.id}`}>{texts.corrections}</a>
            </div>
            {one.shownAs !== null && button('hide', one)}
            {button('leave', one)}
          </li>
        ))}
      </ul>
      {step && (
        <Dialog title={texts[step.change].button} closeLabel={texts.close} open onClose={close}>
          <Sure
            method="DELETE"
            path={filled(paths[step.change], { id: step.of.id })}
            how={filled(texts[step.change].how, { name: step.of.place.name })}
            button={texts[step.change].button}
            failed={texts.failed}
            onDone={() => {
              close();
              onDone(filled(texts[step.change].done, { name: step.of.place.name }));
            }}
            onStale={() => {
              close();
              onStale();
            }}
          />
        </Dialog>
      )}
    </section>
  );
}
