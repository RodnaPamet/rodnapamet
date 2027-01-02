'use client';

import type { Receipt } from '@rodnapamet/contracts';
import { containsEgn, REPORT_WORDS } from '@rodnapamet/domain';
import { Alert, FormColumn, RibbonButton, TextArea } from '@rodnapamet/ui';
import { useState, type SyntheticEvent } from 'react';
import { OUR_EMAIL } from '../../contact/our-email.ts';
import { ask } from '../../forms/ask.ts';
import { filled } from '../../forms/filled.ts';
import { useFirstMistake } from '../../forms/hooks.ts';
import type { ANSWERED } from './words.ts';

const FIELDS = ['objection'] as const;

type State = 'writing' | 'sending' | 'taken' | 'tooMany' | 'failed';

/** Whoever reported says why they do not agree with our answer. The link of the receipt is their only key. */
export function Objection({
  to,
  token,
  texts,
  onDone,
}: {
  readonly to: string;
  readonly token: string;
  readonly texts: (typeof ANSWERED)['bg']['form'];
  readonly onDone: (receipt: Receipt) => void;
}) {
  const [state, setState] = useState<State>('writing');
  const [wrong, setWrong] = useState<{ readonly objection?: string }>({});
  const form = useFirstMistake(FIELDS, wrong);

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;
    const objection = new FormData(event.currentTarget).get('objection') as string;
    const hasEgn = containsEgn(objection);
    setWrong(hasEgn ? { objection: texts.egn } : {});
    if (hasEgn) {
      setState('writing');
      return;
    }
    setState('sending');
    const answer = await ask('POST', to, { token, objection });
    const { outcome } = answer;
    if (outcome === 'done') {
      onDone(answer.body as Receipt);
    } else if (outcome === 'wrong' && answer.fields.includes('objection')) {
      setWrong({ objection: filled(texts.wrong, REPORT_WORDS) });
      setState('writing');
    } else if (outcome === 'taken' || outcome === 'gone') {
      setState('taken');
    } else {
      setState(outcome === 'tooMany' ? outcome : 'failed');
    }
  };

  return (
    <FormColumn
      ref={form}
      aria-label={texts.title}
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      <TextArea
        label={texts.words}
        hint={texts.hint}
        name="objection"
        rows={6}
        required
        minLength={REPORT_WORDS.min}
        maxLength={REPORT_WORDS.max}
        error={wrong.objection}
      />
      <RibbonButton type="submit">
        {state === 'sending' ? texts.sending : texts.submit}
      </RibbonButton>
      {state !== 'writing' && state !== 'sending' && (
        <Alert tone="error">{filled(texts[state], { email: OUR_EMAIL })}</Alert>
      )}
    </FormColumn>
  );
}
