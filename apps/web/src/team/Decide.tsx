'use client';

import { Fold } from '@rodnapamet/ui';
import { filled } from '../forms/filled.ts';
import { reasonIn, ReasonField } from './ReasonField.tsx';
import { TeamForm, type TeamFormTexts } from './TeamForm.tsx';

type Decision = 'accept' | 'decline';

export interface DecideTexts {
  readonly accept: TeamFormTexts;
  readonly decline: TeamFormTexts &
    Readonly<Record<'open' | 'reason' | 'reasonHint' | 'wrongReason', string>>;
}

const NOTHING: readonly string[] = [];
const REASON = ['reason'];

/** Yes, or no with a reason. */
export function Decide({
  path,
  name,
  texts,
  insteadOfYes,
  onDone,
  onStale,
}: {
  /** Of the API. It names what is decided. */
  readonly path: string;
  /** Tells the forms of a page apart for people who hear it. */
  readonly name: string;
  readonly texts: DecideTexts;
  /** Why it can only be declined. */
  readonly insteadOfYes?: string | undefined;
  readonly onDone: (decision: Decision) => void;
  readonly onStale: () => void;
}) {
  const named = <T extends TeamFormTexts>(form: T): T => ({
    ...form,
    title: filled(form.title, { name }),
  });
  return (
    <>
      {insteadOfYes === undefined ? (
        <TeamForm
          path={path}
          fields={NOTHING}
          read={() => ({ decision: 'accept' })}
          wrongs={{}}
          texts={named(texts.accept)}
          onDone={() => {
            onDone('accept');
          }}
          onStale={onStale}
        >
          {() => null}
        </TeamForm>
      ) : (
        <p>{insteadOfYes}</p>
      )}
      <Fold title={texts.decline.open}>
        <TeamForm
          path={path}
          fields={REASON}
          read={(entries) => {
            const reason = reasonIn(entries);
            return reason === undefined ? REASON : { decision: 'decline', reason };
          }}
          wrongs={{ reason: texts.decline.wrongReason }}
          texts={named(texts.decline)}
          onDone={() => {
            onDone('decline');
          }}
          onStale={onStale}
        >
          {(wrong) => <ReasonField texts={texts.decline} wrong={wrong['reason']} />}
        </TeamForm>
      </Fold>
    </>
  );
}
