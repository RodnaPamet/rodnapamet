import type { AboutMember } from '@rodnapamet/contracts';
import { containsEgn } from '@rodnapamet/domain';
import {
  Alert,
  BirthdayField,
  birthdayIn,
  FormColumn,
  RibbonButton,
  TextField,
} from '@rodnapamet/ui';
import { useState, type ComponentProps, type SyntheticEvent } from 'react';
import { ask } from '../forms/ask.ts';
import { useFirstMistake } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';

const FIELDS = ['name', 'bornOn'] as const;
type Field = (typeof FIELDS)[number];

export interface AboutTexts {
  readonly title: string;
  readonly name: string;
  readonly nameHint: string;
  readonly submit: string;
  readonly sending: string;
  readonly failed: string;
  readonly wrong: Readonly<Record<Field | 'egn', string>>;
}

/** Asks members for their name and, the first time, for their birthday. */
export function AboutForm({
  method,
  to,
  name,
  longest,
  birthday,
  language,
  texts,
  onDone,
  onGone,
}: {
  readonly method: 'POST' | 'PUT';
  readonly to: string;
  /** As it is now. */
  readonly name?: string;
  /** How many characters a name may have. */
  readonly longest: number;
  readonly birthday?: Pick<ComponentProps<typeof BirthdayField>, 'texts' | 'hint'>;
  readonly language: Locale;
  readonly texts: AboutTexts;
  readonly onDone: (name: string, answer: unknown) => void;
  /** Nobody is signed in any more. */
  readonly onGone: () => void;
}) {
  const [state, setState] = useState<'writing' | 'sending' | 'failed'>('writing');
  const [wrong, setWrong] = useState<Partial<Record<Field, string>>>({});
  const form = useFirstMistake(FIELDS, wrong);

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;
    const entries = new FormData(event.currentTarget);
    const about: Partial<AboutMember> & { name: string } = {
      name: entries.get('name') as string,
      ...(birthday && { bornOn: birthdayIn(entries, 'bornOn') }),
    };
    if (containsEgn(about.name)) {
      setWrong({ name: texts.wrong.egn });
      setState('writing');
      return;
    }
    setWrong({});
    setState('sending');
    const answer = await ask(method, to, about);
    if (answer.outcome === 'done') {
      onDone(about.name, answer.body);
    } else if (answer.outcome === 'notYou') {
      onGone();
    } else if (answer.outcome === 'wrong') {
      const { fields } = answer;
      const known = FIELDS.filter((field) => fields.includes(field));
      setWrong(Object.fromEntries(known.map((field) => [field, texts.wrong[field]])));
      setState(known.length > 0 ? 'writing' : 'failed');
    } else {
      setState('failed');
    }
  };

  return (
    <FormColumn ref={form} aria-label={texts.title} onSubmit={(event) => void submit(event)}>
      <TextField
        label={texts.name}
        name="name"
        autoComplete="name"
        required
        maxLength={longest}
        defaultValue={name}
        hint={texts.nameHint}
        error={wrong.name}
      />
      {birthday && (
        <BirthdayField {...birthday} name="bornOn" language={language} error={wrong.bornOn} />
      )}
      {state === 'failed' && <Alert tone="error">{texts.failed}</Alert>}
      <RibbonButton type="submit">
        {state === 'sending' ? texts.sending : texts.submit}
      </RibbonButton>
    </FormColumn>
  );
}
