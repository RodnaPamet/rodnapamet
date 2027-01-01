'use client';

import type { RecordingConsent } from '@rodnapamet/contracts';
import { canAgree, purposeFor } from '@rodnapamet/domain';
import { Alert, Choices, Lead, RibbonButton, TextButton } from '@rodnapamet/ui';
import { useState } from 'react';
import { ask } from '../../forms/ask.ts';
import { filled } from '../../forms/filled.ts';
import { useSameId } from '../../forms/hooks.ts';
import type { Locale } from '../../i18n/routing.ts';
import type { Agreement, AskingTexts } from '../questions/Asking.tsx';
import { type Heard, type Part, placeIn, type Told } from './interview.ts';

type Way = RecordingConsent['way'];

export type AgreeingTexts = Omit<AskingTexts, 'wrong' | 'how'> &
  Readonly<
    Record<
      | ('how' | 'heard' | 'heardHint' | 'begins' | 'ends' | 'from' | 'to')
      | ('nameQuestion' | 'nameYes'),
      string
    >
  > & { readonly wrong: Readonly<Record<'way' | 'heard' | 'open', string>> };

/** To what somebody agrees: to the recording, to their name beside it, or to one of somebody who has died. */
export type Agreements = Readonly<
  Record<'recording' | 'remembered' | 'named', Omit<Agreement, 'path'>>
>;

const WAYS = ['tap', 'spoken', 'signed'] as const satisfies readonly Way[];

/** One speaker agrees: with a tap, aloud in the recording, before the contributor, or on paper. */
export function Agreeing({
  speaker,
  path,
  agreements,
  parts,
  now,
  said,
  isOpen,
  texts,
  language,
  onCancel,
  onGiven,
}: {
  readonly speaker: Told;
  readonly path: string;
  readonly agreements: Agreements;
  readonly parts: readonly Part[];
  /** Where the player is. */
  readonly now: Heard | undefined;
  /** How they agree, as chosen in the form around this. */
  readonly said: Way | null;
  /** Somebody wants to go on while the consent is neither written down nor given up. */
  readonly isOpen: boolean;
  readonly texts: AgreeingTexts;
  readonly language: Locale;
  readonly onCancel: () => void;
  /** With the words that were agreed to, and the code for the slip of whoever has no account. */
  readonly onGiven: (text: string, code: string | null) => void;
}) {
  const [state, setState] = useState<
    'resting' | 'sending' | 'way' | 'heard' | 'failed' | 'tooMany' | 'moved'
  >('resting');
  const [from, setFrom] = useState<Heard>();
  const [to, setTo] = useState<Heard>();
  const idOf = useSameId();
  const namedIdOf = useSameId();

  const purpose = purposeFor(speaker);
  const mustBeHeard = canAgree(speaker, 'spoken', true);
  const isOwn = canAgree(speaker, 'tap', false);
  const ways = WAYS.filter(
    (way) => way !== 'tap' && canAgree(speaker, way, way === 'spoken' && mustBeHeard),
  );
  const way = isOwn ? 'tap' : said;
  const isHeard = way === 'spoken' && mustBeHeard;

  const agree = async (form: HTMLFormElement | null) => {
    if (state === 'sending' || !form) return;
    const named = new FormData(form).has('agreedName') ? agreements.named : null;
    if (!way) {
      setState('way');
      return;
    }
    const heard =
      isHeard && from?.file === to?.file && from && to && from.second < to.second
        ? { file: from.file, from: from.second, to: to.second }
        : null;
    if (isHeard && !heard) {
      setState('heard');
      return;
    }
    setState('sending');
    const words = {
      ...{ purpose, language, way, textVersion: agreements[purpose].version },
      heard,
    };
    const consent: RecordingConsent = {
      ...words,
      id: idOf({ ...words, named }),
      named: named && { id: namedIdOf({ ...words, named }), textVersion: named.version },
    };
    const answer = await ask('POST', path, consent);
    if (answer.outcome === 'done') {
      const { code } = answer.body as { readonly code: string | null };
      onGiven([agreements[purpose].text, ...(named ? [named.text] : [])].join(' '), code);
      return;
    }
    const { outcome } = answer;
    if (outcome === 'wrong' && answer.fields.some((field) => field.startsWith('heard'))) {
      setState('heard');
      return;
    }
    setState(outcome === 'tooMany' || outcome === 'failed' ? outcome : 'moved');
  };

  return (
    <>
      <Lead>{agreements[purpose].text}</Lead>
      {purpose === 'recording' && (
        <>
          <Lead>{agreements.named.text}</Lead>
          <Choices
            question={texts.nameQuestion}
            name="agreedName"
            several
            options={[{ value: 'yes', text: texts.nameYes }]}
          />
        </>
      )}
      {!isOwn && (
        <Choices
          question={texts.how}
          name="agreedWay"
          options={ways.map((value) =>
            value === 'spoken'
              ? mustBeHeard
                ? { value, text: texts.heard, hint: texts.heardHint }
                : { value, text: texts.spoken }
              : { value, text: texts.signed, hint: texts.signedHint },
          )}
        />
      )}
      {isHeard && now && (
        <>
          <TextButton
            onClick={() => {
              setFrom(now);
            }}
          >
            {filled(texts.begins, { place: placeIn(parts, now) })}
          </TextButton>
          {from && <p>{filled(texts.from, { place: placeIn(parts, from) })}</p>}
          <TextButton
            onClick={() => {
              setTo(now);
            }}
          >
            {filled(texts.ends, { place: placeIn(parts, now) })}
          </TextButton>
          {to && <p>{filled(texts.to, { place: placeIn(parts, to) })}</p>}
        </>
      )}
      {(state === 'way' || state === 'heard') && <Alert tone="error">{texts.wrong[state]}</Alert>}
      {isOpen && <Alert tone="error">{texts.wrong.open}</Alert>}
      {(state === 'failed' || state === 'tooMany' || state === 'moved') && (
        <Alert tone="error">{texts[state]}</Alert>
      )}
      <RibbonButton name="agreed" onClick={(event) => void agree(event.currentTarget.form)}>
        {state === 'sending' ? texts.sending : isOwn ? texts.agree : texts.write}
      </RibbonButton>
      <p>
        <TextButton onClick={onCancel}>{texts.cancel}</TextButton>
      </p>
    </>
  );
}
