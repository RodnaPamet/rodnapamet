'use client';

import type { ContactMessage } from '@rodnapamet/contracts';
import { containsEgn } from '@rodnapamet/domain';
import { Alert, FormColumn, RibbonButton, TextArea, TextField } from '@rodnapamet/ui';
import {
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentRef,
  type SyntheticEvent,
} from 'react';

const FIELDS = ['name', 'email', 'text'] as const;
type Field = (typeof FIELDS)[number];
type Wrong = Partial<Record<Field, string>>;

/** What became of a message. */
type Outcome = 'sent' | 'tooMany' | 'failed' | readonly Field[];

interface Texts extends Record<Field | 'sent' | 'tooMany' | 'failed', string> {
  readonly title: string;
  readonly textHint: string;
  readonly trap: string;
  readonly submit: string;
  readonly sending: string;
  readonly wrong: Readonly<Record<Field | 'egn', string>>;
}

const never = () => () => undefined;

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
  const works = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const [state, setState] = useState<'writing' | 'sending' | 'sent' | 'tooMany' | 'failed'>(
    'writing',
  );
  const [wrong, setWrong] = useState<Wrong>({});
  const form = useRef<ComponentRef<'form'>>(null);
  const attempt = useRef({ id: '', written: '' });

  // Brings whoever can not see the page to the first mistake, together with its explanation.
  useLayoutEffect(() => {
    const first = FIELDS.find((field) => wrong[field]);
    const field = first && form.current?.elements.namedItem(first);
    if (field instanceof HTMLElement) field.focus();
  }, [wrong]);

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
    // The same words sent again are the same message, in case only the answer was lost.
    const written = JSON.stringify(message);
    if (attempt.current.written !== written) attempt.current = { id: crypto.randomUUID(), written };
    const outcome = await send(to, { ...message, id: attempt.current.id });
    if (typeof outcome === 'string') {
      setState(outcome);
    } else {
      setState('writing');
      setWrong(Object.fromEntries(outcome.map((field) => [field, texts.wrong[field]])));
    }
  };

  if (state === 'sent') {
    return (
      <div tabIndex={-1} ref={(place) => place?.focus()}>
        <Alert tone="success">{texts.sent}</Alert>
      </div>
    );
  }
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

async function send(to: string, message: ContactMessage): Promise<Outcome> {
  try {
    const response = await fetch(to, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(20_000),
    });
    if (response.ok) return 'sent';
    if (response.status === 429) return 'tooMany';
    const { error } = (await response.json()) as { error?: { fields?: readonly string[] } };
    const wrong = FIELDS.filter((field) => error?.fields?.includes(`body.${field}`));
    return wrong.length > 0 ? wrong : 'failed';
  } catch {
    return 'failed';
  }
}
