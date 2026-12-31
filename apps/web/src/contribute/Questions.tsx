'use client';

import type { DraftWish, OwnItemPage } from '@rodnapamet/contracts';
import { Suspense, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import type { Locale } from '../i18n/routing.ts';
import { draftOf, keeperOf } from './draft.ts';
import { Picture } from './Picture.tsx';
import { spotOf, type Spot } from './spot.ts';
import { Living, type LivingTexts } from './questions/Living.tsx';
import { Pointer } from './questions/Pointer.tsx';
import { Rights, type RightsTexts } from './questions/Rights.tsx';
import { Send, type Answered, type SendTexts } from './questions/Send.tsx';
import type { Question, StepTexts } from './questions/Step.tsx';
import { What, type WhatTexts } from './questions/What.tsx';
import { When, type WhenTexts } from './questions/When.tsx';
import { Where, type WhereTexts } from './questions/Where.tsx';
import { Who, type WhoTexts } from './questions/Who.tsx';
import { sayDate, type DateTexts } from './say-date.ts';

export interface QuestionTexts extends StepTexts {
  readonly what: WhatTexts;
  readonly when: WhenTexts;
  readonly where: WhereTexts;
  readonly who: WhoTexts;
  readonly rights: RightsTexts;
  readonly living: LivingTexts;
  readonly send: SendTexts;
  readonly dates: DateTexts;
}

const QUESTIONS = ['what', 'when', 'where', 'who', 'rights', 'living'] as const;
type Name = (typeof QUESTIONS)[number];

/** The fields that the server names when a question has no answer yet. */
const FIELDS: Readonly<Record<Name, readonly string[]>> = {
  what: ['title'],
  when: ['date', 'dated'],
  where: ['settlements'],
  who: ['mentions'],
  rights: ['holder', 'institution', 'rights', 'rightsNote'],
  living: ['showsLiving'],
};

/** Asks about a draft, one question at a time beneath its picture, and hands it over at the end. */
export function Questions({
  item,
  picture,
  paths,
  texts,
  words,
  language,
  onChanged,
}: {
  readonly item: OwnItemPage;
  /** Nothing until the first photograph is checked. */
  readonly picture: { readonly src: string; readonly alt: string } | undefined;
  /** With the number of the item in them already. */
  readonly paths: Readonly<Record<'keep' | 'send' | 'removeFile' | 'search', string>>;
  readonly texts: QuestionTexts;
  readonly words: ComponentProps<typeof Where>['words'];
  readonly language: Locale;
  /** The item is not what this page has read any more. */
  readonly onChanged: () => void;
}) {
  const [draft, setDraft] = useState<DraftWish>(() => draftOf(item));
  const [places, setPlaces] = useState<ComponentProps<typeof Where>['places']>(item.places);
  /** Whoever comes back to an answered draft begins at its end. */
  const [step, setStep] = useState(item.facts.title === null ? 0 : QUESTIONS.length);

  /** Who is being pointed at, and the button that began it. */
  const [pointed, setPointed] = useState<number>();
  const opener = useRef<HTMLElement>(null);

  const go = (to: number) => () => {
    setStep(to);
    setPointed(undefined);
  };
  const question: Question = {
    ...{ draft, number: step + 1, count: QUESTIONS.length, common: texts },
    keep: keeperOf(paths.keep, draft, setDraft),
    onNext: go(step + 1),
    onBack: step === 0 ? undefined : go(step - 1),
  };

  const people = draft.mentions;
  const person = pointed === undefined ? undefined : people[pointed];
  const onSpot = (position: Spot | null) => {
    const moved = people.map((one) => (one === person ? { ...one, position } : one));
    setDraft({ ...draft, mentions: moved });
  };
  const onReady = () => {
    setPointed(undefined);
    opener.current?.focus();
  };

  const asked = (): ReactNode => {
    const name = QUESTIONS[step];
    if (name === 'what') return <What {...question} texts={texts.what} />;
    if (name === 'when') {
      return (
        <Suspense fallback={null}>
          <When {...question} texts={texts.when} dates={texts.dates} language={language} />
        </Suspense>
      );
    }
    if (name === 'where') {
      return (
        <Where
          {...question}
          {...{ texts: texts.where, places, search: paths.search, words, language }}
          onPlaces={setPlaces}
        />
      );
    }
    if (name === 'who') {
      return (
        <Who
          {...question}
          texts={texts.who}
          onPeople={(mentions) => {
            setDraft({ ...draft, mentions });
            setPointed(undefined);
          }}
          onPoint={
            picture &&
            ((place, button) => {
              opener.current = button;
              setPointed(place);
            })
          }
        />
      );
    }
    if (name === 'rights') return <Rights {...question} texts={texts.rights} />;
    if (name === 'living') return <Living {...question} texts={texts.living} />;

    const said: Readonly<Record<Name, string | null>> = {
      what: draft.title,
      when: draft.date ? sayDate(draft.date.edtf, texts.dates, language) : draft.dated,
      where: places.map((place) => place.name).join(', ') || null,
      who: draft.mentions.map((person) => person.name).join(', ') || null,
      rights: draft.rights && texts.rights.choices[draft.rights],
      living:
        draft.showsLiving === null ? null : draft.showsLiving ? texts.living.yes : texts.living.no,
    };
    const answers: readonly Answered[] = QUESTIONS.map((one, place) => ({
      ...{ title: texts[one].title, answer: said[one], fields: FIELDS[one], onChange: go(place) },
    }));
    return (
      <Send
        {...{ answers, files: item.files, paths, texts: texts.send }}
        onSent={onChanged}
        onStale={onChanged}
      />
    );
  };
  return (
    <>
      <Pointer
        pointed={person && { name: person.name, spot: spotOf(person), onSpot, onReady }}
        texts={texts.who.point}
      >
        {picture && <Picture {...picture} marks={people.map(spotOf)} onPoint={person && onSpot} />}
      </Pointer>
      {asked()}
    </>
  );
}
