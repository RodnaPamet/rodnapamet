'use client';

import type { FoundPlace, FoundPlaces } from '@rodnapamet/contracts';
import { LONGEST_QUESTION } from '@rodnapamet/domain';
import { type FoundOption, SearchField } from '@rodnapamet/ui';
import { useEffect, useState } from 'react';
import { type Answer, ask } from '../forms/ask.ts';
import { filled } from '../forms/filled.ts';
import { useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import { nameIn } from './names.ts';
import type { PickerWords } from './picker-words.ts';

/** One letter fits hundreds of places. */
const FEWEST_LETTERS = 2;
/** Long enough to type the next letter in. */
const PAUSE = 200;

/** Lets somebody choose one place by typing any of its names. */
export function PlacePicker({
  from,
  locale,
  words,
  name,
  error,
  onPick,
}: {
  /** The address that finds places. */
  readonly from: string;
  readonly locale: Locale;
  readonly words: PickerWords;
  /** Of the box and what is wrong with it, where it stands in a form. */
  readonly name?: string | undefined;
  readonly error?: string | undefined;
  /** Null as soon as somebody changes the name of the place they had chosen. */
  readonly onPick: (place: FoundPlace | null) => void;
}) {
  const works = useWorks();
  const [typed, type] = useState('');
  const [picked, setPicked] = useState<FoundOption | null>(null);
  const [answer, setAnswer] = useState<{ question: string; came: Answer } | null>(null);
  const question = typed.trim();
  const isAsked = !picked && question.length >= FEWEST_LETTERS;

  useEffect(() => {
    if (!isAsked) return;
    let isWanted = true;
    const timer = setTimeout(() => {
      void ask('GET', `${from}?${new URLSearchParams({ typed: question }).toString()}`).then(
        (came) => {
          if (isWanted) setAnswer({ question, came });
        },
      );
    }, PAUSE);
    return () => {
      isWanted = false;
      clearTimeout(timer);
    };
  }, [from, isAsked, question]);

  // What was found for the letters before stays until the next answer is there.
  const came = isAsked ? answer?.came : undefined;
  const found = came?.outcome === 'done' ? (came.body as FoundPlaces) : NOTHING;
  const isWaiting = isAsked && answer?.question !== question;
  const options = found.places.map((place) => optionOf(place, locale, words));

  const status = () => {
    if (picked) return `${picked.name}, ${picked.about}`;
    if (!isAsked) return '';
    if (isWaiting) return words.searching;
    if (came?.outcome !== 'done' && came?.outcome !== 'wrong') return words.failed;
    const count = options.length;
    if (count === 0) return words.nothing;
    if (count === 1) return words.one;
    return filled(found.hasMore ? words.more : words.some, { count });
  };

  return (
    <SearchField
      label={words.label}
      hint={words.hint}
      name={name}
      error={error}
      listLabel={words.list}
      disabled={!works}
      maxLength={LONGEST_QUESTION}
      typed={typed}
      onType={(text) => {
        if (picked) onPick(null);
        setPicked(null);
        type(text);
        // One letter is no question, so nothing found before belongs to it.
        if (text.trim().length < FEWEST_LETTERS) setAnswer(null);
      }}
      options={options}
      isWaiting={isWaiting}
      status={status()}
      onPick={(id) => {
        const place = found.places.find((one) => one.id === id);
        if (!place) return;
        const option = optionOf(place, locale, words);
        setPicked(option);
        setAnswer(null);
        type(option.name);
        onPick(place);
      }}
    />
  );
}

const NOTHING: FoundPlaces = { places: [], hasMore: false };

/** "Монтана" and "по-рано Фердинанд, град, община Монтана, област Монтана". */
function optionOf(place: FoundPlace, locale: Locale, words: PickerWords): FoundOption {
  const { municipality, region, country, foundBy } = place;
  const isAbroad = country !== null && country !== 'BG';
  const titles: Readonly<Record<string, string>> = words.municipality;
  const titleOf = titles[country ?? 'other'] ?? words.municipality.other;
  return {
    id: place.id,
    name: nameIn(locale, place),
    about: [
      foundBy && filled(words.foundBy[foundBy.kind], { name: foundBy.name }),
      words.kinds[place.status === 'existing' ? place.kind : 'former'],
      municipality && filled(titleOf, { name: nameIn(locale, municipality) }),
      // Abroad this is a land, such as Македония, and says less than the country of today.
      region && filled(isAbroad ? '{name}' : words.region, { name: nameIn(locale, region) }),
      isAbroad && words.today[country],
    ]
      .filter(Boolean)
      .join(', '),
  };
}
