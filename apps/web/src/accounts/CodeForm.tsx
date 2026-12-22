'use client';

import { bulgarianMobile, containsEgn } from '@rodnapamet/domain';
import { Alert, FormColumn, RibbonButton, TextButton, TextField } from '@rodnapamet/ui';
import { useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ask, type Refused } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import { useFirstMistake, useSameId, useWorks } from '../forms/hooks.ts';
import { SecondStep, type SecondStepProps } from './SecondStep.tsx';
import { rememberSignedIn } from './signed-in.ts';
import { WhoseNumber, type WhoseNumberTexts } from './WhoseNumber.tsx';

const FIELDS = ['contact', 'code'] as const;
type Field = (typeof FIELDS)[number];

/** Where a code can go. */
type Kind = 'email' | 'phone';
const INPUTS = {
  email: { type: 'email', autoComplete: 'email' },
  phone: { type: 'tel', autoComplete: 'tel' },
} as const satisfies Record<Kind, object>;

export interface CodeTexts {
  readonly title: string;
  readonly contact: string;
  readonly contactHint?: string;
  readonly code: string;
  /** Stands before the address or the number, while somebody waits for the code. */
  readonly sentTo: string;
  readonly newCode: string;
  readonly sentAgain: string;
  readonly otherContact: string;
  readonly submit: string;
  readonly sending: string;
  readonly done: ReactNode;
  readonly refused: Readonly<Record<Refused, ReactNode>>;
  readonly wrong: Readonly<Record<Field, string>> & {
    /** For an address with somebody's ЕГН in it. */
    readonly egn?: string;
  };
  /** For a number that may have gone to somebody else. Without it nobody is asked. */
  readonly whose?: WhoseNumberTexts;
}

/** A code that is on its way. */
interface Call {
  readonly id: string;
  readonly contact: string;
  /** Which one it is for this address or number, beginning with 1. */
  readonly time: number;
}

/** Asks for a telephone number or an address, sends a code there, and asks for that. */
export function CodeForm({
  kind,
  to,
  wish,
  longest,
  next,
  secondStep,
  onEnd,
  texts,
  children,
}: {
  readonly kind: Kind;
  /** Where one asks for a code, and where one brings it. */
  readonly to: {
    readonly ask: string;
    readonly enter: { readonly method: 'POST' | 'PUT'; readonly path: string };
  };
  /** What else our server wants to know before it sends a code. */
  readonly wish: object;
  /** How much somebody can type as a number or an address. */
  readonly longest: number;
  /** Where somebody goes whom the code has signed in. */
  readonly next?: string;
  /** For somebody whom the code alone does not sign in. */
  readonly secondStep?: SecondStepProps;
  /** Called once there is nothing left to do here, because it is done or needs a new sign-in. */
  readonly onEnd?: (how: 'done' | 'notYou') => void;
  readonly texts: CodeTexts;
  /** What the form is for. It goes away once a code is on its way. */
  readonly children: ReactNode;
}) {
  const works = useWorks();
  const [contact, setContact] = useState('');
  const [call, setCall] = useState<Call>();
  const [half, setHalf] = useState<string>();
  const [state, setState] = useState<'writing' | 'sending' | 'done' | Refused>('writing');
  /** What they last said to the question whose number it is. It is there once our server has asked. */
  const [whose, setWhose] = useState<{ readonly isMine: boolean | undefined }>();
  const [wrong, setWrong] = useState<Partial<Record<Field, string>>>({});
  const form = useFirstMistake(FIELDS, wrong);
  const idOf = useSameId();

  /** Tells what came of a request, and whether the page can go on. */
  const send = async (method: 'POST' | 'PUT', path: string, words: object, field: Field) => {
    setState('sending');
    setWrong({});
    const answer = await ask(method, path, words);
    if (answer.outcome === 'wrong') {
      const isAsked = texts.whose !== undefined && answer.fields.includes('isMine');
      const isKnown = answer.fields.includes(field === 'contact' ? kind : field);
      if (isAsked) setWhose((said) => said ?? { isMine: undefined });
      else if (isKnown) setWrong({ [field]: texts.wrong[field] });
      setState(isAsked || isKnown ? 'writing' : 'failed');
    } else if (answer.outcome === 'notYou' && answer.half) {
      setHalf(answer.half);
    } else if (answer.outcome !== 'done') {
      setState(answer.outcome);
      if (answer.outcome === 'notYou') onEnd?.('notYou');
    }
    return answer.outcome === 'done';
  };

  /** Shows the other field. The focus has to move on at once, because the old one goes away. */
  const turnTo = (stage: Call | undefined) => {
    flushSync(() => {
      setWrong({});
      setState('writing');
      setWhose(undefined);
      setHalf(undefined);
      setCall(stage);
    });
    form.current?.querySelector('input')?.focus();
  };

  const sendCode = async (time: number) => {
    const words = { ...wish, [kind]: contact };
    const id = idOf({ ...words, time });
    if (await send('POST', to.ask, { ...words, id }, 'contact')) turnTo({ id, contact, time });
  };

  /** Whatever somebody typed here by mistake, such as an ЕГН, stays in the browser. */
  const mistake = () => {
    if (kind === 'phone') return bulgarianMobile(contact) ? undefined : texts.wrong.contact;
    return containsEgn(contact) ? texts.wrong.egn : undefined;
  };

  const sendContact = async () => {
    const reason = mistake();
    if (!reason) return sendCode(1);
    setState('writing');
    setWrong({ contact: reason });
  };

  const enter = async ({ id }: Call, isMine?: boolean) => {
    const code = form.current?.querySelector('input')?.value;
    const { method, path } = to.enter;
    setWhose((said) => said && { isMine });
    if (!(await send(method, path, { id, code, isMine }, 'code'))) return;
    setState('done');
    onEnd?.('done');
    if (!next) return;
    rememberSignedIn(true);
    location.assign(next);
  };

  /** Goes on with what stands in the form, unless something is on its way already. */
  const goOn = (isMine?: boolean) => {
    if (state !== 'sending') void (call ? enter(call, isMine) : sendContact());
  };

  if (half && secondStep) {
    const again = () => {
      turnTo(undefined);
    };
    return <SecondStep {...secondStep} half={half} onAgain={again} />;
  }
  if (state === 'done') return <Done>{texts.done}</Done>;

  return (
    <>
      {!call && children}
      <FormColumn
        ref={form}
        aria-label={texts.title}
        disabled={!works}
        onSubmit={(event) => {
          event.preventDefault();
          goOn();
        }}
      >
        {call ? (
          <TextField
            key={call.id}
            label={texts.code}
            // The parts of a number stay on one line.
            hint={`${texts.sentTo} ${call.contact.replaceAll(' ', '\u00A0')}`}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            error={wrong.code}
          />
        ) : (
          <TextField
            {...INPUTS[kind]}
            label={texts.contact}
            hint={texts.contactHint}
            name="contact"
            required
            maxLength={longest}
            value={contact}
            onChange={(event) => {
              setContact(event.target.value);
            }}
            error={wrong.contact}
          />
        )}
        {whose && texts.whose && (
          <WhoseNumber
            texts={texts.whose}
            sending={state === 'sending' ? { ...whose, label: texts.sending } : undefined}
            onAnswer={goOn}
          />
        )}
        {state === 'writing' && whose?.isMine === false && !wrong.code && (
          <Alert tone="error">{texts.whose?.stuck}</Alert>
        )}
        {state !== 'writing' && state !== 'sending' && (
          <Alert tone="error">{texts.refused[state]}</Alert>
        )}
        {state === 'writing' && call && call.time > 1 && !wrong.code && !whose && (
          <Alert tone="success">{texts.sentAgain}</Alert>
        )}
        {!whose && (
          <RibbonButton type="submit">
            {state === 'sending' ? texts.sending : texts.submit}
          </RibbonButton>
        )}
      </FormColumn>
      {call && (
        <p>
          <TextButton
            onClick={() => {
              if (state !== 'sending') void sendCode(call.time + 1);
            }}
          >
            {texts.newCode}
          </TextButton>
          <br />
          <TextButton
            onClick={() => {
              if (state !== 'sending') turnTo(undefined);
            }}
          >
            {texts.otherContact}
          </TextButton>
        </p>
      )}
    </>
  );
}
