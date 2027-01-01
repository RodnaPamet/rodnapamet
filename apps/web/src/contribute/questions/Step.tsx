'use client';

import type { DraftWish } from '@rodnapamet/contracts';
import { Alert, FormColumn, RibbonButton, TextButton } from '@rodnapamet/ui';
import { useState, type ReactNode, type SubmitEvent } from 'react';
import { filled } from '../../forms/filled.ts';
import { useFirstMistake, useWorks } from '../../forms/hooks.ts';

/** Changes of a draft, or the names of the fields in which something is wrong. */
export type Told<Draft = DraftWish> = Partial<Draft> | { readonly wrong: readonly string[] };

/** Keeps changes of the draft. The answer names what the server did not take, or what went wrong. */
export type Keep<Draft = DraftWish> = (
  changes: Partial<Draft>,
) => Promise<'kept' | 'failed' | 'tooMany' | 'moved' | { readonly wrong: readonly string[] }>;

export type StepTexts = Readonly<
  Record<'step' | 'next' | 'back' | 'saving' | 'failed' | 'tooMany' | 'moved', string>
>;

/** What each question gets from the page around it. */
export interface Question<Draft = DraftWish> {
  readonly draft: Draft;
  readonly keep: Keep<Draft>;
  readonly number: number;
  readonly count: number;
  readonly common: StepTexts;
  readonly onNext: () => void;
  /** Nothing before the first question. */
  readonly onBack: (() => void) | undefined;
}

/** One question: a title, a few fields, and the way on. The answer is kept before the next question comes. */
export function Step<Draft = DraftWish>({
  title,
  fields,
  wrongs,
  read,
  onChange,
  onKept,
  question: { keep, number, count, common, onNext, onBack },
  more,
  below,
  children,
}: {
  readonly title: string;
  /** In their order on the page, by the names that the server gives them. */
  readonly fields: readonly string[];
  readonly wrongs: Readonly<Record<string, string>>;
  /** "isMore": with the second button. */
  readonly read: (entries: FormData, isMore: boolean) => Told<Draft>;
  /** Hears what stands in the fields after each change. */
  readonly onChange?: (entries: FormData) => void;
  /** After it was kept. With "isMore" the same question is asked once more. */
  readonly onKept?: () => void;
  readonly question: Question<Draft>;
  /** A second button, which keeps the answer and stays with the question. */
  readonly more?: string;
  /** What has been kept with the second button so far. */
  readonly below?: ReactNode;
  readonly children: (wrong: Readonly<Record<string, string | undefined>>) => ReactNode;
}) {
  const works = useWorks();
  const [wrong, setWrong] = useState<Readonly<Record<string, string | undefined>>>({});
  const [state, setState] = useState<'resting' | 'saving' | 'failed' | 'tooMany' | 'moved'>(
    'resting',
  );
  const form = useFirstMistake(fields, wrong);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === 'saving') return;
    const isMore = event.nativeEvent.submitter?.getAttribute('value') === 'more';
    const told = read(new FormData(event.currentTarget), isMore);
    setState('saving');
    const kept = 'wrong' in told ? told : await keep(told);
    if (typeof kept === 'object') {
      setState('resting');
      setWrong(Object.fromEntries(kept.wrong.map((field) => [field, wrongs[field]])));
      return;
    }
    setWrong({});
    setState(kept === 'kept' ? 'resting' : kept);
    if (kept !== 'kept') return;
    onKept?.();
    if (!isMore) onNext();
  }

  return (
    <FormColumn
      ref={form}
      aria-label={title}
      onSubmit={(event) => void submit(event)}
      onChange={(event) => onChange?.(new FormData(event.currentTarget))}
    >
      <p>{filled(common.step, { number, count })}</p>
      <h2>{title}</h2>
      {children(wrong)}
      {more !== undefined && (
        <RibbonButton type="submit" name="then" value="more" disabled={!works}>
          {more}
        </RibbonButton>
      )}
      {below}
      <RibbonButton type="submit" disabled={!works}>
        {state === 'saving' ? common.saving : common.next}
      </RibbonButton>
      {onBack && <TextButton onClick={onBack}>{common.back}</TextButton>}
      {state !== 'resting' && state !== 'saving' && <Alert tone="error">{common[state]}</Alert>}
    </FormColumn>
  );
}
