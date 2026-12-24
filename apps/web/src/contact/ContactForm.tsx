'use client';

import type { ContactMessage } from '@rodnapamet/contracts';
import { containsEgn } from '@rodnapamet/domain';
import { Alert, FormColumn, RibbonButton, TextArea, TextField } from '@rodnapamet/ui';
import { useState, type ReactNode, type SyntheticEvent } from 'react';
import { ask } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import { useFirstMistake, useSameId, useWorks } from '../forms/hooks.ts';

type Field = 'name' | 'email' | 'text';
/** What is wrong, by the name of the field. */
type Wrong = Readonly<Record<string, string | undefined>>;

export interface ContactTexts extends Record<Field | 'sent' | 'tooMany' | 'failed', string> {
  readonly title: string;
  readonly textHint: string;
  readonly trap: string;
  readonly submit: string;
  readonly sending: string;
  readonly wrong: Readonly<Record<string, string>> & { readonly egn: string };
}

const FIELDS = ['name', 'email', 'text'];

/**
 * Writes to us without leaving the page. What somebody wrote stays in the fields until we have it.
 * The browser checks what it can by itself, and the server checks everything again.
 */
export function ContactForm({
  to,
  language,
  limits,
  texts,
  fields = FIELDS,
  message = 'text',
  children,
}: {
  readonly to: string;
  readonly language: ContactMessage['language'];
  readonly limits: Readonly<Record<Field, number>>;
  readonly texts: ContactTexts;
  /** The fields that can hold a mistake, in their order on the page. */
  readonly fields?: readonly string[];
  /** Which of them has the room for many words. */
  readonly message?: string;
  /** What else there is to fill in, before those words. */
  readonly children?: (wrong: Wrong) => ReactNode;
}) {
  const works = useWorks();
  const [state, setState] = useState<'writing' | 'sending' | 'sent' | 'tooMany' | 'failed'>(
    'writing',
  );
  const [wrong, setWrong] = useState<Wrong>({});
  const form = useFirstMistake(fields, wrong);
  const idOf = useSameId();

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;
    // All fields hold text, so there is nothing else among the entries.
    const entries = Object.fromEntries(new FormData(event.currentTarget));
    const { website, ...written } = entries as Record<string, string>;
    const words = { ...written, language };

    const withEgn = fields.filter((field) => containsEgn(written[field] ?? ''));
    setWrong(Object.fromEntries(withEgn.map((field) => [field, texts.wrong.egn])));
    if (withEgn.length > 0) {
      setState('writing');
      return;
    }
    // Only programs fill in what nobody sees. A person whom this hits still learns our address.
    if (website) {
      setState('failed');
      return;
    }

    setState('sending');
    const answer = await ask('POST', to, { ...words, id: idOf(words) });
    if (answer.outcome === 'done') {
      setState('sent');
    } else if (answer.outcome === 'wrong') {
      const known = fields.filter((field) => answer.fields.includes(field));
      setWrong(Object.fromEntries(known.map((field) => [field, texts.wrong[field]])));
      setState(known.length > 0 ? 'writing' : 'failed');
    } else {
      setState(answer.outcome === 'tooMany' ? 'tooMany' : 'failed');
    }
  };

  if (state === 'sent') return <Done>{texts.sent}</Done>;
  // While a message is on its way the fields stay open, or whoever uses the keyboard loses the place.
  return (
    <FormColumn
      ref={form}
      aria-label={texts.title}
      disabled={!works}
      onSubmit={(event) => void submit(event)}
    >
      <TextField
        label={texts.name}
        name="name"
        autoComplete="name"
        required
        maxLength={limits.name}
        error={wrong['name']}
      />
      <TextField
        label={texts.email}
        name="email"
        type="email"
        autoComplete="email"
        required
        maxLength={limits.email}
        error={wrong['email']}
      />
      {children?.(wrong)}
      <TextArea
        label={texts.text}
        hint={texts.textHint}
        name={message}
        rows={8}
        required
        maxLength={limits.text}
        error={wrong[message]}
      />
      <div hidden>
        <TextField label={texts.trap} name="website" autoComplete="off" />
      </div>
      {(state === 'tooMany' || state === 'failed') && <Alert tone="error">{texts[state]}</Alert>}
      <RibbonButton type="submit">
        {state === 'sending' ? texts.sending : texts.submit}
      </RibbonButton>
    </FormColumn>
  );
}
