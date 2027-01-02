'use client';

import type { DraftWish, OwnItemPage } from '@rodnapamet/contracts';
import { WRITTEN, type HiddenPlace } from '@rodnapamet/domain';
import { Suspense, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import type { Locale } from '../i18n/routing.ts';
import { withMoment } from '../accounts/day.ts';
import { filled } from '../forms/filled.ts';
import { draftOf, isLongAgo, keeperOf } from './draft.ts';
import { useHiding } from './hiding.ts';
import { Leaf, type LeafTexts } from './Leaf.tsx';
import { OrderLater } from './order/OrderLater.tsx';
import { Picture } from './Picture.tsx';
import { middle, waysOf } from './placed.ts';
import { spotOf, type Spot } from './spot.ts';
import type { Agreement } from './questions/Asking.tsx';
import { Living, type LivingTexts } from './questions/Living.tsx';
import { Named } from './questions/Named.tsx';
import { Placing } from './questions/Placing.tsx';
import { Rights, type RightsTexts } from './questions/Rights.tsx';
import { Send, type Answered, type SendTexts } from './questions/Send.tsx';
import type { Question, StepTexts } from './questions/Step.tsx';
import { What, type WhatTexts } from './questions/What.tsx';
import { When, type WhenTexts } from './questions/When.tsx';
import { Where, type WhereTexts } from './questions/Where.tsx';
import { Who, type WhoTexts } from './questions/Who.tsx';
import { Whom, type WhomTexts } from './questions/Whom.tsx';
import { sayDate, type DateTexts } from './say-date.ts';

export interface QuestionTexts extends StepTexts {
  readonly what: WhatTexts;
  readonly when: WhenTexts;
  readonly where: WhereTexts;
  readonly who: WhoTexts;
  readonly whom: WhomTexts;
  readonly rights: RightsTexts;
  readonly living: LivingTexts;
  readonly send: SendTexts;
  readonly dates: DateTexts;
  readonly pictures: LeafTexts & { readonly order: string };
}

/** To what people agree on this page, and where whoever has no account takes it back. */
export interface Agreements {
  /** To be seen in the photograph. */
  readonly photo: Agreement;
  /** To give photographs to the contributor. */
  readonly lent: Agreement;
  readonly page: string;
}

/** One of our copies of a photograph or of a page of the item. */
export interface Seen {
  readonly id: string;
  readonly src: string;
  readonly alt: string;
  readonly hidden: readonly HiddenPlace[];
}

const QUESTIONS = ['what', 'when', 'where', 'who', 'whom', 'rights', 'living'] as const;
type Name = (typeof QUESTIONS)[number];

/** The fields that the server names when a question has no answer yet. */
const FIELDS: Readonly<Record<Name, readonly string[]>> = {
  what: ['title'],
  when: ['date', 'dated'],
  where: ['settlements'],
  who: ['mentions'],
  whom: ['giver'],
  rights: ['holder', 'institution', 'rights', 'rightsNote'],
  living: ['showsLiving', 'hidden'],
};

/** Asks about a draft, one question at a time beneath its picture, and hands it over at the end. */
export function Questions({
  item,
  pictures,
  paths,
  texts,
  words,
  agreements: { photo, lent, page },
  language,
  onOrdered,
  onChanged,
}: {
  readonly item: OwnItemPage;
  /** Those that are checked already. */
  readonly pictures: readonly Seen[];
  /** With the number of the item in them already. */
  readonly paths: Readonly<Record<'keep' | 'send' | 'removeFile' | 'search' | 'order', string>>;
  readonly texts: QuestionTexts;
  readonly words: ComponentProps<typeof Where>['words'];
  readonly agreements: Agreements;
  readonly language: Locale;
  /** The checked files are in this order from now on. */
  readonly onOrdered: (files: readonly string[]) => void;
  /** The item is not what this page has read any more. */
  readonly onChanged: () => void;
}) {
  const [draft, setDraft] = useState<DraftWish>(() => draftOf(item));
  const [places, setPlaces] = useState<ComponentProps<typeof Where>['places']>(item.places);
  const [consents, setConsents] = useState(item.consents);
  const [givers, setGivers] = useState(item.givers);
  /** Whoever comes back to an answered draft begins at its end. */
  const [step, setStep] = useState(item.facts.title === null ? 0 : QUESTIONS.length);

  const questions = isLongAgo(draft) ? QUESTIONS.filter((one) => one !== 'living') : QUESTIONS;
  const name = questions[step];

  /** Then nobody is in one place of it, neither to be named nor to be hidden. */
  const isWritten = WRITTEN.includes(item.facts.kind);

  /** The places of the people are places in the first one. */
  const [leaf, setLeaf] = useState(0);
  const isOnFirst = name === 'who' && !isWritten;
  const at = isOnFirst || leaf >= pictures.length ? 0 : leaf;
  const picture = pictures[at];

  /** At the beginning and at the end somebody looks at them as a whole. A file with many pages has its own order. */
  const checked = item.files.filter((file) => file.state === 'ready').map((file) => file.id);
  const canBeMoved =
    (name === 'what' || name === undefined) &&
    pictures.length > 1 &&
    pictures.length === checked.length &&
    pictures.every(({ id }) => checked.includes(id));

  const hiding = useHiding(picture?.id, draft, setDraft, texts.living.hide);
  const isHiding =
    name === 'living' && !isWritten && draft.showsLiving === true && picture !== undefined;

  /** Who is being pointed at, and the button that began it. */
  const [pointed, setPointed] = useState<number>();
  const opener = useRef<HTMLElement>(null);

  const go = (to: number) => () => {
    setStep(to);
    setPointed(undefined);
    hiding.onLeave();
  };
  const question: Question = {
    ...{ draft, number: step + 1, count: questions.length, common: texts },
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

  const around = (): Omit<ComponentProps<typeof Placing>, 'children'> => {
    if (isHiding) return hiding.around;
    if (!person) return { sentence: undefined, isCalled: false, placed: undefined };
    const words = texts.who.point;
    const spot = spotOf(person);
    return {
      ...{ sentence: filled(words.touch, { name: person.name }), isCalled: true },
      placed: {
        ...{ name: person.name, sliders: waysOf(spot ?? middle, words, onSpot) },
        ready: words.ready,
        onReady: () => {
          setPointed(undefined);
          opener.current?.focus();
        },
        remove: words.unmark,
        onRemove:
          spot === null
            ? undefined
            : () => {
                onSpot(null);
              },
      },
    };
  };

  const asked = (): ReactNode => {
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
            picture && !isWritten
              ? (place, button) => {
                  opener.current = button;
                  setPointed(place);
                }
              : undefined
          }
        />
      );
    }
    if (name === 'whom') {
      const { agree: asking, slip } = texts.living;
      return (
        <Whom
          {...{ ...question, givers, page, language, asking, slip }}
          {...{ texts: texts.whom, agreement: lent }}
          onGiver={(giver) => {
            setGivers([giver, ...givers]);
          }}
        />
      );
    }
    if (name === 'rights') return <Rights {...question} texts={texts.rights} />;
    if (name === 'living' && isWritten) return <Named {...question} texts={texts.living} />;
    if (name === 'living') {
      return (
        <Living
          {...{ ...question, ...hiding.asked, texts: texts.living, consents, language }}
          {...{ agreement: photo, page }}
          onConsent={(consent) => {
            setConsents([...consents, consent]);
          }}
          onAnswer={(showsLiving) => {
            setDraft({ ...draft, showsLiving });
            hiding.onLeave();
          }}
        />
      );
    }

    const giver = givers.find(({ id }) => id === draft.giver);
    const said: Readonly<Record<Name, string | null>> = {
      what: draft.title,
      when: draft.date ? sayDate(draft.date.edtf, texts.dates, language) : draft.dated,
      where: places.map((place) => place.name).join(', ') || null,
      who: draft.mentions.map((person) => person.name).join(', ') || null,
      whom: giver
        ? withMoment(texts.whom.given, giver.givenAt, language)
        : draft.giver === null && draft.holder !== null
          ? texts.whom.own
          : null,
      rights: draft.rights && texts.rights.choices[draft.rights],
      living:
        draft.showsLiving === null ? null : draft.showsLiving ? texts.living.yes : texts.living.no,
    };
    const answers: readonly Answered[] = questions.map((one, place) => ({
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
      <Placing {...around()}>
        {picture && (
          <Picture
            {...{ src: picture.src, alt: picture.alt }}
            marks={at === 0 ? people.map(spotOf) : []}
            {...(isHiding ? hiding.onPicture : { veils: hiding.shown, onPoint: person && onSpot })}
          />
        )}
        {!isOnFirst && (
          <Leaf
            {...{ seen: at, count: pictures.length, texts: texts.pictures }}
            onSee={(to) => {
              setLeaf(to);
              hiding.onLeave();
            }}
          />
        )}
      </Placing>
      {canBeMoved && (
        <OrderLater
          {...{ files: checked, seen: at, path: paths.order, language, onStale: onChanged }}
          title={texts.pictures.order}
          onMoved={(files, to) => {
            onOrdered(files);
            setLeaf(to);
          }}
        />
      )}
      {asked()}
    </>
  );
}
