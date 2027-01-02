'use client';

import type { MetRecording } from '@rodnapamet/contracts';
import { LONGEST_SEARCH } from '@rodnapamet/domain';
import {
  Alert,
  Fold,
  FormColumn,
  Parchment,
  RibbonButton,
  SelectField,
  TextButton,
  TextField,
} from '@rodnapamet/ui';
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import { ask } from '../forms/ask.ts';
import { useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import type { PickerWords } from '../places/picker-words.ts';
import { PlacePicker } from '../places/PlacePicker.tsx';
import { Browse } from './Browse.tsx';
import { Found } from './Found.tsx';
import { RESULTS } from './results.ts';
import { goTo, queryOf, useQuery, type Wish, wishIn } from './wish.ts';
import type { SearchWords } from './words.ts';

/** As the fields outside the fold stand. Here and not in a style file, for the reason given at Fold. */
const COLUMN: CSSProperties = {
  display: 'grid',
  justifyItems: 'center',
  gap: 22,
  paddingBottom: 12,
};

export interface Option {
  readonly id: string;
  readonly name: string;
}

/** The addresses of our server and of other pages. */
export interface SearchAddresses {
  /** Under which our server finds items, and under which their pictures stand. */
  readonly items: string;
  readonly random: string;
  readonly totals: string;
  readonly places: string;
  /** What stands before the number of an item in the address of its page. */
  readonly item: string;
  /** Where one adds something. */
  readonly add: string;
}

/** Older photographs hardly exist. Whoever looks for an older book leaves the years alone. */
const FIRST_DECADE = 1850;

/** Looks for something in the whole archive. What somebody looks for stands in the address of the page. */
export function SearchArchive({
  locale,
  words,
  kinds,
  areas,
  today,
  picker,
  addresses,
  children,
}: {
  readonly locale: Locale;
  readonly words: SearchWords;
  readonly kinds: readonly Option[];
  /** All regions and lands, by their names in addresses. */
  readonly areas: readonly Option[];
  /** The year up to which one can choose. */
  readonly today: number;
  readonly picker: PickerWords;
  readonly addresses: SearchAddresses;
  /** Stands above the form. */
  readonly children: ReactNode;
}) {
  const decades = decadesUntil(today);
  const works = useWorks();
  const query = useQuery();
  const asked = wishIn(query ?? '');
  // The form follows the address, also when somebody goes back.
  const [draft, setDraft] = useState({ for: query, wish: asked, box: 0, isPicked: false });
  if (draft.for !== query) {
    // The box for a place remembers what somebody picked in it, so another place needs a new box.
    const stays = draft.wish.place === asked.place;
    setDraft({
      ...{ for: query, wish: asked },
      ...{ box: draft.box + (stays ? 0 : 1), isPicked: stays && draft.isPicked },
    });
  }
  const [isUnclear, setUnclear] = useState(false);

  const results = useRef<HTMLDivElement>(null);
  const sent = useRef(false);
  useEffect(() => {
    // They lie below the form, and whoever has a small screen would not see that they came.
    if (sent.current) results.current?.scrollIntoView();
    sent.current = false;
  }, [query]);

  const wishFor = (name: keyof Wish, value: string) => {
    setDraft((before) => ({ ...before, wish: { ...before.wish, [name]: value } }));
  };
  const field = (name: keyof Wish) => ({
    name,
    value: draft.wish[name] ?? '',
    onChange: ({ target }: { readonly target: { readonly value: string } }) => {
      wishFor(name, target.value);
    },
  });
  const choose = (name: keyof Wish, label: string, options: readonly Option[]) => (
    <SelectField label={label} {...field(name)}>
      <option value="">{words.any}</option>
      {options.map(({ id, name: shown }) => (
        <option key={id} value={id}>
          {shown}
        </option>
      ))}
    </SelectField>
  );
  const years = (name: 'from' | 'to', offered: readonly number[]) => {
    const given = Number(asked[name]);
    const all = given && !offered.includes(given) ? [given, ...offered] : offered;
    return all.map((year) => ({ id: String(year), name: String(year) }));
  };

  return (
    <>
      <Parchment>
        {children}
        <FormColumn
          role="search"
          disabled={!works}
          onSubmit={(event) => {
            event.preventDefault();
            const place = event.currentTarget.elements.namedItem('place') as HTMLInputElement;
            const isWrong = place.value.trim() !== '' && !draft.isPicked;
            setUnclear(isWrong);
            if (isWrong) {
              const fold = place.closest('details');
              if (fold) fold.open = true;
              place.focus();
              return;
            }
            sent.current = true;
            goTo(draft.wish);
          }}
        >
          <TextField
            label={words.typed}
            hint={words.typedHint}
            maxLength={LONGEST_SEARCH}
            enterKeyHint="search"
            autoComplete="off"
            {...field('typed')}
          />
          <Fold title={words.choices}>
            <div style={COLUMN}>
              <TextField
                label={words.family}
                hint={words.familyHint}
                maxLength={LONGEST_SEARCH}
                autoComplete="off"
                {...field('family')}
              />
              {choose('kind', words.kind, kinds)}
              <PlacePicker
                key={draft.box}
                name="place"
                error={isUnclear ? words.choosePlace : undefined}
                from={addresses.places}
                locale={locale}
                words={picker}
                onPick={(place) => {
                  wishFor('place', place?.id ?? '');
                  setDraft((before) => ({ ...before, isPicked: place !== null }));
                  setUnclear(false);
                }}
              />
              {choose('area', words.area, areas)}
              {choose('from', words.from, years('from', decades))}
              {choose(
                'to',
                words.to,
                years(
                  'to',
                  decades.map((first) => first + 9),
                ),
              )}
            </div>
          </Fold>
          <RibbonButton type="submit">{words.action}</RibbonButton>
        </FormColumn>
        <AnyRecording {...{ works, words, addresses }} />
      </Parchment>
      <Browse {...{ words, areas, decades }} from={addresses.totals} />
      <div ref={results} id={RESULTS}>
        {query !== undefined && (
          <Found
            key={queryOf(asked)}
            wish={asked}
            {...{ locale, words, kinds, areas, addresses }}
          />
        )}
      </div>
    </>
  );
}

/** Leads to a recording that chance has chosen. */
function AnyRecording({
  works,
  words,
  addresses,
}: {
  readonly works: boolean;
  readonly words: SearchWords;
  readonly addresses: SearchAddresses;
}) {
  const [state, setState] = useState<'resting' | 'asking' | 'none' | 'failed'>('resting');
  return (
    <>
      <p>
        <TextButton
          disabled={!works || state === 'asking'}
          onClick={() => {
            setState('asking');
            void ask('GET', addresses.random).then((answer) => {
              const id = answer.outcome === 'done' && (answer.body as MetRecording).id;
              if (id) location.assign(`${addresses.item}/${id}`);
              else setState(id === false ? 'failed' : 'none');
            });
          }}
        >
          {words.random}
        </TextButton>
      </p>
      {state === 'none' && <Alert>{words.noRecording}</Alert>}
      {state === 'failed' && <Alert tone="error">{words.notLoaded}</Alert>}
    </>
  );
}

function decadesUntil(year: number): readonly number[] {
  const count = Math.floor((year - FIRST_DECADE) / 10) + 1;
  return Array.from({ length: count }, (_, place) => FIRST_DECADE + place * 10);
}
