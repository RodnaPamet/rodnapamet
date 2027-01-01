'use client';

import type { FoundPlace } from '@rodnapamet/contracts';
import {
  DECLARED,
  type Declared,
  MENTIONED_NAME,
  MOST_SPEAKERS,
  type Relation,
  RELATIONS,
  SHOWN_AS,
  type ShownAs,
} from '@rodnapamet/domain';
import { Choices, SelectField, TextButton, TextField } from '@rodnapamet/ui';
import { type ComponentProps, Fragment, useState } from 'react';
import css from '../../accounts/Devices.module.css';
import { takeFocus } from '../../forms/focus.ts';
import { filled } from '../../forms/filled.ts';
import type { Locale } from '../../i18n/routing.ts';
import { PlacePicker } from '../../places/PlacePicker.tsx';
import { Step, type Question, type Told as Answer } from '../questions/Step.tsx';
import { textIn, yearIn } from '../questions/text-in.ts';
import { oneOf, type Told, type WholeInterview } from './interview.ts';

type Words =
  | ('title' | 'about' | 'list' | 'none' | 'full' | 'change' | 'changing' | 'remove' | 'removes')
  | ('fresh' | 'relation' | 'choose' | 'name' | 'nameHint' | 'declared' | 'age' | 'ageHint')
  | ('bornIn' | 'diedIn' | 'yearHint' | 'home' | 'homeHint' | 'homeRemove')
  | ('shownAs' | 'add' | 'save');

export interface SpeakersTexts extends Readonly<Record<Words, string>> {
  readonly relations: Readonly<Record<Relation, string>>;
  readonly lives: Readonly<Record<Declared, string>>;
  readonly shown: Readonly<Record<ShownAs, string>>;
  readonly wrong: Readonly<
    Record<'relation' | 'name' | 'age' | 'bornIn' | 'diedIn' | 'home', string>
  >;
}

/** A town or a village, as it is called here. */
export type Home = Pick<FoundPlace, 'id' | 'name'>;

const FIELDS = ['relation', 'name', 'age', 'bornIn', 'diedIn', 'home'];

/** Years of age, null for nothing, or undefined for what is none. */
function ageIn(entries: FormData): number | null | undefined {
  const text = textIn(entries, 'age');
  if (text === null) return null;
  return /^[1-9]\d{0,2}$/u.test(text) ? Number(text) : undefined;
}

/** Whoever stands in the fields, null if nobody does, or what is wrong. */
function speakerIn(
  entries: FormData,
  { before, home }: { readonly before: Told | undefined; readonly home: string | null },
): Told | null | { readonly wrong: readonly string[] } {
  const name = textIn(entries, 'name');
  const relation = oneOf(RELATIONS, textIn(entries, 'relation'));
  const [age, bornIn, diedIn] = [
    ageIn(entries),
    yearIn(entries, 'bornIn'),
    yearIn(entries, 'diedIn'),
  ];
  const isEmpty = [name, relation, age, bornIn, diedIn, home].every((said) => said === null);
  if (isEmpty && !before) return null;
  if (!relation || !name || age === undefined || bornIn === undefined || diedIn === undefined) {
    const wrong = { relation, name, age: age !== undefined, bornIn: bornIn !== undefined };
    return {
      wrong: [
        ...Object.entries(wrong).flatMap(([field, isRight]) => (isRight ? [] : [field])),
        ...(diedIn === undefined ? ['diedIn'] : []),
      ],
    };
  }
  const said = oneOf(DECLARED, textIn(entries, 'declared')) ?? 'unknown';
  const declared = relation === 'self' ? 'living' : diedIn === null ? said : 'deceased';
  return {
    ...{ id: before?.id ?? crypto.randomUUID(), name, declared, relation, age, home, diedIn },
    // We do not ask when somebody was born who may be alive.
    bornIn: declared === 'deceased' ? bornIn : (before?.bornIn ?? null),
    shownAs: oneOf(SHOWN_AS, textIn(entries, 'shownAs')) ?? before?.shownAs ?? 'initials',
  };
}

/** Who tells their story in the recording, and what of them may be seen beside it. */
export function Speakers({
  texts,
  homes,
  search,
  words,
  language,
  onSpeakers,
  onHome,
  onKept,
  ...question
}: Question<WholeInterview> & {
  readonly texts: SpeakersTexts;
  /** The places where they live, by name. */
  readonly homes: readonly Home[];
  /** The address that finds places. */
  readonly search: string;
  readonly words: ComponentProps<typeof PlacePicker>['words'];
  readonly language: Locale;
  readonly onSpeakers: (speakers: readonly Told[]) => void;
  /** Hears of each place that somebody has chosen. */
  readonly onHome: (home: Home) => void;
  readonly onKept: () => void;
}) {
  const { speakers } = question.draft;
  /** Who stands in the fields. Nobody while it is somebody new. */
  const [chosen, setChosen] = useState<Told>();
  const [now, setNow] = useState<Pick<Told, 'relation' | 'declared' | 'home'>>();
  /** Other fields each time. */
  const [turn, setTurn] = useState(0);
  const turnTo = (speaker: Told | undefined) => {
    setChosen(speaker);
    setNow(speaker);
    setTurn((count) => count + 1);
  };
  const home = now?.home ?? null;
  const isDeceased = now?.relation !== 'self' && now?.declared === 'deceased';
  const canWrite = chosen !== undefined || speakers.length < MOST_SPEAKERS;
  const nameOf = (id: string) => homes.find((one) => one.id === id)?.name ?? '';

  function read(entries: FormData, isMore: boolean): Answer<WholeInterview> {
    if (!canWrite) return { speakers };
    const told = speakerIn(entries, { before: chosen, home });
    if (told === null) return isMore ? { wrong: ['relation', 'name'] } : { speakers };
    if ('wrong' in told) return told;
    return {
      speakers: chosen
        ? speakers.map((speaker) => (speaker.id === chosen.id ? told : speaker))
        : [...speakers, told],
    };
  }

  return (
    <Step
      title={texts.title}
      fields={FIELDS}
      wrongs={texts.wrong}
      question={question}
      {...(canWrite && { more: chosen ? texts.save : texts.add })}
      onChange={(entries) => {
        setNow({
          relation: oneOf(RELATIONS, textIn(entries, 'relation')) ?? 'other',
          declared: oneOf(DECLARED, textIn(entries, 'declared')) ?? 'unknown',
          home,
        });
      }}
      onKept={() => {
        turnTo(undefined);
        onKept();
      }}
      read={read}
    >
      {(wrong) => (
        <>
          <p>{texts.about}</p>
          {speakers.length === 0 ? (
            <p>{texts.none}</p>
          ) : (
            <>
              <ul className={css['devices']} aria-label={texts.list}>
                {speakers.map((speaker) => (
                  <li key={speaker.id}>
                    <div>
                      <b>{speaker.name}</b>
                      <small>{texts.relations[speaker.relation]}</small>
                    </div>
                    <TextButton
                      onClick={() => {
                        turnTo(speaker);
                      }}
                    >
                      {filled(texts.change, { name: speaker.name })}
                    </TextButton>
                    <TextButton
                      onClick={() => {
                        onSpeakers(speakers.filter(({ id }) => id !== speaker.id));
                        if (speaker.id === chosen?.id) turnTo(undefined);
                      }}
                    >
                      {filled(texts.remove, { name: speaker.name })}
                    </TextButton>
                  </li>
                ))}
              </ul>
              <p>{texts.removes}</p>
            </>
          )}
          {!canWrite && <p>{texts.full}</p>}
          {canWrite && (
            <Fragment key={turn}>
              <h3 ref={chosen && takeFocus} tabIndex={-1}>
                {chosen ? filled(texts.changing, { name: chosen.name }) : texts.fresh}
              </h3>
              <SelectField
                label={texts.relation}
                name="relation"
                defaultValue={chosen?.relation ?? ''}
                error={wrong['relation']}
              >
                <option value="">{texts.choose}</option>
                {RELATIONS.map((relation) => (
                  <option key={relation} value={relation}>
                    {texts.relations[relation]}
                  </option>
                ))}
              </SelectField>
              <TextField
                label={texts.name}
                hint={texts.nameHint}
                name="name"
                maxLength={MENTIONED_NAME.max}
                autoComplete="off"
                defaultValue={chosen?.name}
                error={wrong['name']}
              />
              {now?.relation !== 'self' && (
                <Choices
                  question={texts.declared}
                  name="declared"
                  options={DECLARED.map((value) => ({ value, text: texts.lives[value] }))}
                  chosen={[now?.declared ?? 'unknown']}
                />
              )}
              <TextField
                label={texts.age}
                hint={texts.ageHint}
                name="age"
                inputMode="numeric"
                autoComplete="off"
                defaultValue={chosen?.age ?? undefined}
                error={wrong['age']}
              />
              {isDeceased &&
                (['bornIn', 'diedIn'] as const).map((field) => (
                  <TextField
                    key={field}
                    label={texts[field]}
                    hint={texts.yearHint}
                    name={field}
                    inputMode="numeric"
                    autoComplete="off"
                    defaultValue={chosen?.[field] ?? undefined}
                    error={wrong[field]}
                  />
                ))}
              {home === null ? (
                <PlacePicker
                  from={search}
                  locale={language}
                  words={{ ...words, label: texts.home, hint: texts.homeHint }}
                  name="home"
                  error={wrong['home']}
                  onPick={(place) => {
                    if (!place) return;
                    onHome(place);
                    setNow({ relation: 'other', declared: 'unknown', ...now, home: place.id });
                  }}
                />
              ) : (
                <p>
                  {`${texts.home}: `}
                  <b>{nameOf(home)}</b>{' '}
                  <TextButton
                    onClick={() => {
                      setNow(now && { ...now, home: null });
                    }}
                  >
                    {texts.homeRemove}
                  </TextButton>
                </p>
              )}
              {!isDeceased && (
                <Choices
                  question={texts.shownAs}
                  name="shownAs"
                  options={SHOWN_AS.map((value) => ({ value, text: texts.shown[value] }))}
                  chosen={[chosen?.shownAs ?? 'initials']}
                />
              )}
            </Fragment>
          )}
        </>
      )}
    </Step>
  );
}
