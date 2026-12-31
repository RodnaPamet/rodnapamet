'use client';

import type { FoundPlace, OwnItemPage } from '@rodnapamet/contracts';
import { TextButton } from '@rodnapamet/ui';
import { useState, type ComponentProps } from 'react';
import css from '../../accounts/Devices.module.css';
import { filled } from '../../forms/filled.ts';
import type { Locale } from '../../i18n/routing.ts';
import { PlacePicker } from '../../places/PlacePicker.tsx';
import { Step, type Question } from './Step.tsx';

export type WhereTexts = Readonly<Record<'title' | 'chosen' | 'none' | 'remove', string>> & {
  readonly wrong: Readonly<Record<'settlements', string>>;
};

type Place = Pick<OwnItemPage['places'][number], 'id' | 'name' | 'municipality'>;

const FIELDS = ['settlements'];

/** The towns and villages that it belongs to. */
export function Where({
  texts,
  places,
  search,
  words,
  language,
  onPlaces,
  ...question
}: Question & {
  readonly texts: WhereTexts;
  readonly places: readonly Place[];
  /** The address that finds places. */
  readonly search: string;
  readonly words: ComponentProps<typeof PlacePicker>['words'];
  readonly language: Locale;
  readonly onPlaces: (places: readonly Place[]) => void;
}) {
  /** An empty box after each choice. */
  const [picked, setPicked] = useState(0);
  const add = (place: FoundPlace | null) => {
    if (!place) return;
    setPicked((count) => count + 1);
    const { id, name, municipality } = place;
    if (places.some((one) => one.id === id)) return;
    onPlaces([...places, { id, name, municipality: municipality?.name ?? null }]);
  };
  return (
    <Step
      title={texts.title}
      fields={FIELDS}
      wrongs={texts.wrong}
      question={question}
      read={() => ({ settlements: places.map(({ id }) => id) })}
    >
      {(wrong) => (
        <>
          <PlacePicker
            key={picked}
            from={search}
            locale={language}
            words={words}
            name="settlements"
            error={wrong['settlements']}
            onPick={add}
          />
          {places.length === 0 ? (
            <p>{texts.none}</p>
          ) : (
            <ul className={css['devices']} aria-label={texts.chosen}>
              {places.map(({ id, name, municipality }) => (
                <li key={id}>
                  <div>
                    <b>{name}</b>
                    <small>{municipality}</small>
                  </div>
                  <TextButton
                    onClick={() => {
                      onPlaces(places.filter((place) => place.id !== id));
                    }}
                  >
                    {filled(texts.remove, { name })}
                  </TextButton>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Step>
  );
}
