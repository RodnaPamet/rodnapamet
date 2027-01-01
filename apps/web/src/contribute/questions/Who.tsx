'use client';

import type { DraftWish } from '@rodnapamet/contracts';
import { DECLARED, MENTIONED_NAME, type Declared } from '@rodnapamet/domain';
import { Choices, TextButton, TextField } from '@rodnapamet/ui';
import { useState } from 'react';
import css from '../../accounts/Devices.module.css';
import { filled } from '../../forms/filled.ts';
import type { PlacingTexts } from '../placed.ts';
import { Step, type Question, type Told } from './Step.tsx';
import { textIn } from './text-in.ts';

type Person = DraftWish['mentions'][number];

const ROLES = ['named', 'made'] as const satisfies Person['role'][];

type Words = 'title' | 'about' | 'list' | 'none' | 'name' | 'nameHint' | 'declared' | Declared;
type MoreWords = 'bornIn' | 'diedIn' | 'yearHint' | 'add' | 'remove' | 'years';

export type WhoTexts = Readonly<Record<Words | MoreWords, string>> & {
  readonly point: PlacingTexts & Readonly<Record<'show' | 'touch' | 'unmark', string>>;
  readonly wrong: Readonly<Record<'name' | 'bornIn' | 'diedIn', string>>;
  /** What somebody can be to something written. In a photograph everybody is shown. */
  readonly roles?: Readonly<Record<'question' | (typeof ROLES)[number], string>>;
};

const FIELDS = ['name', 'bornIn', 'diedIn'];

/** A year, null for nothing, or undefined for what is no year. */
function yearIn(entries: FormData, name: string): number | null | undefined {
  const text = textIn(entries, name);
  if (text === null) return null;
  return /^\d{4}$/u.test(text) ? Number(text) : undefined;
}

/** Adds whoever stands in the fields to those who are named already. */
function withPerson(people: readonly Person[], entries: FormData): Told {
  const name = textIn(entries, 'name');
  const [bornIn, diedIn] = [yearIn(entries, 'bornIn'), yearIn(entries, 'diedIn')];
  if (name === null) {
    const isEmpty = bornIn === null && diedIn === null;
    return isEmpty ? { mentions: people } : { wrong: ['name'] };
  }
  const wrong = [
    ...(bornIn === undefined ? ['bornIn'] : []),
    ...(diedIn === undefined ? ['diedIn'] : []),
  ];
  if (bornIn === undefined || diedIn === undefined) return { wrong };
  const said = textIn(entries, 'declared') as Declared | null;
  // Whoever has a year of death is not alive, whatever was chosen before it was typed.
  const declared = diedIn === null ? (said ?? 'unknown') : 'deceased';
  const role = (textIn(entries, 'role') ?? 'shown') as Person['role'];
  const person: Person = { role, name, declared, bornIn, diedIn, position: null };
  return { mentions: [...people, person] };
}

/** The people in the picture, or those of whom something written tells, one after another. */
export function Who({
  texts,
  onPeople,
  onPoint,
  ...question
}: Question & {
  readonly texts: WhoTexts;
  readonly onPeople: (people: readonly Person[]) => void;
  /** Wants to say where in the picture somebody is. Nothing while there is no picture to see. */
  readonly onPoint: ((place: number, button: HTMLElement) => void) | undefined;
}) {
  const people = question.draft.mentions;
  /** Empty fields after each person. */
  const [added, setAdded] = useState(0);
  const yearsOf = ({ bornIn, diedIn }: Person) =>
    bornIn === null && diedIn === null
      ? ''
      : filled(texts.years, { born: bornIn ?? '?', died: diedIn ?? '' });
  return (
    <Step
      key={added}
      title={texts.title}
      fields={FIELDS}
      wrongs={texts.wrong}
      question={question}
      more={texts.add}
      onKept={() => {
        setAdded((count) => count + 1);
      }}
      read={(entries) => withPerson(people, entries)}
    >
      {(wrong) => (
        <>
          <p>{texts.about}</p>
          {people.length === 0 ? (
            <p>{texts.none}</p>
          ) : (
            <ul className={css['devices']} aria-label={texts.list}>
              {people.map((person, place) => (
                <li key={person.id ?? `${String(place)} ${person.name}`}>
                  <div>
                    <b>
                      {person.position && `${String(place + 1)}. `}
                      {person.name}
                    </b>
                    <small>{yearsOf(person)}</small>
                    {texts.roles && person.role === 'made' && <small>{texts.roles.made}</small>}
                  </div>
                  {onPoint && (
                    <TextButton
                      onClick={(event) => {
                        onPoint(place, event.currentTarget);
                      }}
                    >
                      {filled(texts.point.show, { name: person.name })}
                    </TextButton>
                  )}
                  <TextButton
                    onClick={() => {
                      onPeople(people.filter((one) => one !== person));
                    }}
                  >
                    {filled(texts.remove, { name: person.name })}
                  </TextButton>
                </li>
              ))}
            </ul>
          )}
          <TextField
            label={texts.name}
            hint={texts.nameHint}
            name="name"
            maxLength={MENTIONED_NAME.max}
            autoComplete="off"
            error={wrong['name']}
          />
          {texts.roles && (
            <Choices
              question={texts.roles.question}
              name="role"
              options={ROLES.map((value) => ({ value, text: texts.roles?.[value] ?? value }))}
              chosen={['named']}
            />
          )}
          <Choices
            question={texts.declared}
            name="declared"
            options={DECLARED.map((value) => ({ value, text: texts[value] }))}
            chosen={['unknown']}
          />
          {(['bornIn', 'diedIn'] as const).map((name) => (
            <TextField
              key={name}
              label={texts[name]}
              hint={texts.yearHint}
              name={name}
              inputMode="numeric"
              maxLength={4}
              autoComplete="off"
              error={wrong[name]}
            />
          ))}
        </>
      )}
    </Step>
  );
}
