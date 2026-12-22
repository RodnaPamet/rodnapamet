'use client';

import type { ContactMessage } from '@rodnapamet/contracts';
import { containsEgn } from '@rodnapamet/domain';
import { Alert, FormColumn, RibbonButton, TextArea, TextField } from '@rodnapamet/ui';
import { useState, type SyntheticEvent } from 'react';
import { ask } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import { useFirstMistake, useSameId, useWorks } from '../forms/hooks.ts';

const FIELDS = ['name', 'email', 'text'] as const;
type Field = (typeof FIELDS)[number];
type Wrong = Partial<Record<Field, string>>;

interface Texts extends Record<Field | 'sent' | 'tooMany' | 'failed', string> {
  readonly title: string;
  readonly textHint: string;
  readonly trap: string;
  readonly submit: string;
  readonly sending: string;
  readonly wrong: Readonly<Record<Field | 'egn', string>>;
}

/**
 * Writes to us without leaving the page. What somebody wrote stays in the fields until we have it.
 * The browser checks what it can by itself, and the server checks everything again.
 */
export function ContactForm({
  to,
  language,
  limits,
  texts,
}: {
  readonly to: string;
  readonly language: ContactMessage['language'];
  readonly limits: Readonly<Record<Field, number>>;
  readonly texts: Texts;
}) {
  const works = useWorks();
  const [state, setState] = useState<'writing' | 'sending' | 'sent' | 'tooMany' | 'failed'>(
    'writing',
  );
  const [wrong, setWrong] = useState<Wrong>({});
  const form = useFirstMistake(FIELDS, wrong);
  const idOf = useSameId();

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;
    // All fields hold text, so there is nothing else among the entries.
    const entries = Object.fromEntries(new FormData(event.currentTarget));
    const { website, ...words } = entries as Record<Field | 'website', string>;
    const message = { ...words, language };

    const withEgn = FIELDS.filter((field) => containsEgn(message[field]));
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
    const answer = await ask('POST', to, { ...message, id: idOf(message) });
    if (answer.outcome === 'done') {
      setState('sent');
    } else if (answer.outcome === 'wrong') {
      const known = FIELDS.filter((field) => answer.fields.includes(field));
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
        error={wrong.name}
      />
      <TextField
        label={texts.email}
        name="email"
        type="email"
        autoComplete="email"
        required
        maxLength={limits.email}
        error={wrong.email}
      />
      <TextArea
        label={texts.text}
        hint={texts.textHint}
        name="text"
        rows={8}
        required
        maxLength={limits.text}
        error={wrong.text}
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
