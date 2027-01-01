'use client';

import type { Report, SentReport } from '@rodnapamet/contracts';
import { containsEgn, REPORT_KINDS, REPORT_WORDS } from '@rodnapamet/domain';
import {
  Alert,
  Choices,
  FormColumn,
  Lead,
  RibbonButton,
  TextArea,
  TextField,
} from '@rodnapamet/ui';
import { useState, type SyntheticEvent } from 'react';
import { OUR_EMAIL } from '../contact/our-email.ts';
import { ask } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import { filled } from '../forms/filled.ts';
import { takeFocus } from '../forms/focus.ts';
import { useFirstMistake, useSameId } from '../forms/hooks.ts';
import { REPORTING } from './words.ts';

export interface ReportAbout {
  /** What is reported. */
  readonly item: string;
  readonly to: string;
  /** The page that shows what has become of a report. */
  readonly receipts: string;
  readonly language: Report['language'];
  readonly limits: Readonly<Record<'name' | 'email', number>>;
}

/** The fields in which something can be wrong that the browser does not notice, in their order on the page. */
const FIELDS = ['explanation', 'name', 'email'] as const;

const REFUSED = ['gone', 'tooMany', 'failed'] as const;

type State = 'writing' | 'sending' | (typeof REFUSED)[number] | SentReport;

/** Anybody tells us what is wrong with an item, without an account and without leaving its page. */
export function ReportForm({ item, to, receipts, language, limits }: ReportAbout) {
  const texts = REPORTING[language];
  const [state, setState] = useState<State>('writing');
  const [wrong, setWrong] = useState<Readonly<Partial<Record<string, string>>>>({});
  const form = useFirstMistake(FIELDS, wrong);
  const idOf = useSameId();

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;
    // All fields hold text, so there is nothing else among the entries.
    const entries = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const { website, isTrue, ...fields } = entries;
    // Nobody has to say who they are. What they leave empty is not sent at all.
    const written = Object.fromEntries(Object.entries(fields).filter(([, words]) => words.trim()));

    const withEgn = FIELDS.filter((field) => containsEgn(written[field] ?? ''));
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
    const report = { item, ...written, isTrue: isTrue !== undefined, language };
    const answer = await ask('POST', to, { ...report, id: idOf(report) });
    if (answer.outcome === 'done') {
      setState(answer.body as SentReport);
    } else if (answer.outcome === 'wrong') {
      const known = FIELDS.filter((field) => answer.fields.includes(field));
      setWrong(Object.fromEntries(known.map((field) => [field, texts.wrong[field]])));
      setState(known.length > 0 ? 'writing' : 'failed');
    } else {
      setState(REFUSED.find((refused) => refused === answer.outcome) ?? 'failed');
    }
  };

  if (typeof state === 'object') {
    return (
      <>
        <Done>
          {filled(texts.sent, { number: state.number })}{' '}
          {state.isHidden ? texts.hidden : texts.visible}
        </Done>
        <Lead>
          {texts.keep}{' '}
          <a href={`${receipts}#${state.receipt}`}>
            {filled(texts.receipt, { number: state.number })}
          </a>
        </Lead>
      </>
    );
  }
  // While a report is on its way the fields stay open, or whoever uses the keyboard loses the place.
  return (
    <>
      <h2 tabIndex={-1} ref={takeFocus}>
        {texts.title}
      </h2>
      <Lead>{texts.how}</Lead>
      <FormColumn
        ref={form}
        aria-label={texts.title}
        onSubmit={(event) => {
          void submit(event);
        }}
      >
        <Choices
          question={texts.kind}
          name="kind"
          required
          options={REPORT_KINDS.map((kind) => ({ value: kind, ...texts.kinds[kind] }))}
        />
        <TextArea
          label={texts.explanation}
          hint={texts.explanationHint}
          name="explanation"
          rows={6}
          required
          minLength={REPORT_WORDS.min}
          maxLength={REPORT_WORDS.max}
          error={wrong['explanation'] && filled(wrong['explanation'], REPORT_WORDS)}
        />
        <TextField
          label={texts.name}
          name="name"
          autoComplete="name"
          maxLength={limits.name}
          error={wrong['name']}
        />
        <TextField
          label={texts.email}
          hint={texts.emailHint}
          name="email"
          type="email"
          autoComplete="email"
          maxLength={limits.email}
          error={wrong['email']}
        />
        <Choices
          question={texts.isTrue}
          name="isTrue"
          several
          required
          options={[{ value: 'yes', text: texts.true }]}
        />
        <div hidden>
          <TextField label={texts.trap} name="website" autoComplete="off" />
        </div>
        {state !== 'writing' && state !== 'sending' && (
          <Alert tone="error">{filled(texts[state], { email: OUR_EMAIL })}</Alert>
        )}
        <RibbonButton type="submit">
          {state === 'sending' ? texts.sending : texts.submit}
        </RibbonButton>
      </FormColumn>
    </>
  );
}
