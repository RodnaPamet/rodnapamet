'use client';

import type { OwnRecognitions } from '@rodnapamet/contracts';
import { containsEgn, MENTIONED_NAME, POSITIONS, RECOGNISED_FROM } from '@rodnapamet/domain';
import { Alert, Choices, FormColumn, Lead, Notice, RibbonButton, TextField } from '@rodnapamet/ui';
import { useState, type SyntheticEvent } from 'react';
import { NotThere, useOwn } from '../accounts/own.tsx';
import { Picture } from '../contribute/Picture.tsx';
import { middle, waysOf } from '../contribute/placed.ts';
import { textIn, yearIn } from '../contribute/questions/text-in.ts';
import type { Spot } from '../contribute/spot.ts';
import { ask } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import { filled } from '../forms/filled.ts';
import { takeFocus } from '../forms/focus.ts';
import { useFirstMistake, useSameId } from '../forms/hooks.ts';
import type { Locale } from '../i18n/locales.ts';
import { Open } from '../team/Open.tsx';
import { RECOGNISING } from './words.ts';

export interface RecogniseAbout {
  /** Where the recognitions of this item go to and come from. */
  readonly path: string;
  /** The first picture of the item. */
  readonly picture: string;
  readonly title: string;
  readonly home: string;
  readonly language: Locale;
}

/** In their order on the page. The first slider stands for the whole place. */
const FIELDS = ['x', 'name', 'bornIn', 'diedIn'] as const;
type Field = (typeof FIELDS)[number];

const REFUSED = ['gone', 'tooMany', 'failed'] as const;

/** A member says who somebody in the picture is, and sees whom they have named already. */
export function Recognise(about: RecogniseAbout) {
  const texts = RECOGNISING[about.language];
  const { own, refresh } = useOwn<OwnRecognitions>(about.path);
  const [sent, setSent] = useState(0);
  const [said, setSaid] = useState<string>();

  if (typeof own === 'string') {
    return (
      <NotThere {...{ reason: own, home: about.home, onAgain: refresh, texts }}>{null}</NotThere>
    );
  }
  return (
    <>
      <h2 tabIndex={-1} ref={takeFocus}>
        {texts.title}
      </h2>
      <Lead>{texts.how}</Lead>
      <Lead>{texts.onlyDead}</Lead>
      {sent > 0 && <Done key={sent}>{texts.sent}</Done>}
      <Naming
        key={`naming ${String(sent)}`}
        {...about}
        onSent={() => {
          setSaid(undefined);
          setSent((last) => last + 1);
          refresh();
        }}
        onStale={refresh}
      />
      <Notice>{said}</Notice>
      {own.recognitions.length > 0 && (
        <>
          <h3>{texts.waiting}</h3>
          <ul style={{ padding: 0 }}>
            {own.recognitions.map(({ id, name }) => (
              <li key={id}>
                <Open
                  method="DELETE"
                  path={`${about.path}/{id}`}
                  id={id}
                  texts={{
                    ...{ opening: texts.takingBack, failed: texts.failed },
                    ...{ gone: texts.isBack, tooMany: texts.failed },
                  }}
                  onOpened={() => {
                    setSaid(texts.isBack);
                    refresh();
                  }}
                  onStale={refresh}
                >
                  {filled(texts.takeBack, { name })}
                </Open>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** Where somebody is in the picture, who it is, and how the member knows that. */
function Naming({
  path,
  picture,
  title,
  language,
  onSent,
  onStale,
}: RecogniseAbout & { readonly onSent: () => void; readonly onStale: () => void }) {
  const texts = RECOGNISING[language];
  const [spot, setSpot] = useState<Spot>();
  const [state, setState] = useState<'writing' | 'sending' | (typeof REFUSED)[number]>('writing');
  const [wrong, setWrong] = useState<Readonly<Partial<Record<Field, string>>>>({});
  const form = useFirstMistake(FIELDS, wrong);
  const idOf = useSameId();
  const mark = (fields: readonly string[]) => {
    const known = FIELDS.filter((field) => fields.includes(field));
    setWrong(Object.fromEntries(known.map((field) => [field, texts.wrong[field]])));
    setState(known.length > 0 ? 'writing' : 'failed');
  };

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;
    const entries = new FormData(event.currentTarget);
    const name = textIn(entries, 'name');
    const [bornIn, diedIn] = [yearIn(entries, 'bornIn'), yearIn(entries, 'diedIn')];
    const mistakes = [
      ...(spot ? [] : ['x']),
      ...(name === null || containsEgn(name) ? ['name'] : []),
      ...(bornIn === undefined ? ['bornIn'] : []),
      ...(diedIn === undefined ? ['diedIn'] : []),
    ];
    if (mistakes.length > 0) {
      mark(mistakes);
      return;
    }
    setWrong({});
    setState('sending');
    const knownFrom = entries.get('knownFrom') as string;
    const words = { name, bornIn, diedIn, ...spot, knownFrom };
    const answer = await ask('POST', path, { ...words, id: idOf(words) });
    if (answer.outcome === 'done') onSent();
    else if (answer.outcome === 'notYou') onStale();
    else if (answer.outcome === 'wrong') mark(answer.fields);
    else setState(REFUSED.find((refused) => refused === answer.outcome) ?? 'failed');
  };

  return (
    <FormColumn
      ref={form}
      aria-label={texts.title}
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      <p>{texts.point}</p>
      <Picture src={picture} alt={title} marks={[spot ?? null]} onPoint={setSpot} />
      {waysOf(spot ?? middle, texts, setSpot).map(({ label, value, onMove }, place) => (
        <TextField
          key={label}
          {...{ type: 'range', min: 0, max: POSITIONS, step: POSITIONS / 100, label, value }}
          // Only the first one is called to, when nobody has touched the picture.
          {...(place === 0 && { name: 'x', error: wrong.x })}
          onChange={(event) => {
            onMove(event.currentTarget.valueAsNumber);
          }}
        />
      ))}
      <TextField
        label={texts.name}
        hint={texts.nameHint}
        name="name"
        required
        maxLength={MENTIONED_NAME.max}
        autoComplete="off"
        error={wrong.name}
      />
      {(['bornIn', 'diedIn'] as const).map((field) => (
        <TextField
          key={field}
          label={texts[field]}
          hint={texts.yearHint}
          name={field}
          inputMode="numeric"
          maxLength={4}
          autoComplete="off"
          error={wrong[field]}
        />
      ))}
      <Choices
        question={texts.knownFrom}
        name="knownFrom"
        required
        options={RECOGNISED_FROM.map((from) => ({ value: from, text: texts.from[from] }))}
      />
      <Choices
        question={texts.hasDied}
        name="hasDied"
        several
        required
        options={[{ value: 'yes', text: texts.died }]}
      />
      {state !== 'writing' && state !== 'sending' && <Alert tone="error">{texts[state]}</Alert>}
      <RibbonButton type="submit">
        {state === 'sending' ? texts.sending : texts.submit}
      </RibbonButton>
    </FormColumn>
  );
}
