'use client';

import type { FoundMember } from '@rodnapamet/contracts';
import { Alert, TextField } from '@rodnapamet/ui';
import { useState, type ReactNode } from 'react';
import { TeamForm } from './TeamForm.tsx';
import type { SearchTexts } from './texts.ts';
import { isAccountNumber, wishOf } from './wish.ts';

const FIELDS = ['who'];

const focus = (place: HTMLElement | null) => place?.focus();

/** Finds one account for our team. It never looks by itself, because every search is written down. */
export function Search({
  path,
  number = '',
  texts,
  onStale,
  show,
}: {
  readonly path: string;
  /** Of the account that somebody is likely to look for. */
  readonly number?: string;
  readonly texts: SearchTexts;
  readonly onStale: () => void;
  readonly show: (member: FoundMember) => ReactNode;
}) {
  /** Counted, because the same account found again starts from its beginning. */
  const [answer, setAnswer] = useState<{ time: number; member: FoundMember | null }>();
  const { find } = texts;
  return (
    <>
      <TeamForm
        path={path}
        fields={FIELDS}
        read={(entries) => wishOf(entries.get('who') as string) ?? FIELDS}
        wrongs={{ who: find.wrong }}
        texts={{ ...texts, taken: texts.failed, ...find }}
        onDone={(body) => {
          const { member } = body as { member: FoundMember | null };
          setAnswer((last) => ({ time: (last?.time ?? 0) + 1, member }));
        }}
        onStale={onStale}
      >
        {(wrong) => (
          <TextField
            defaultValue={isAccountNumber(number) ? number : undefined}
            label={find.who}
            name="who"
            autoComplete="off"
            spellCheck={false}
            required
            maxLength={254}
            hint={find.whoHint}
            error={wrong['who']}
          />
        )}
      </TeamForm>
      {answer?.member === null && (
        <div key={answer.time} ref={focus} tabIndex={-1}>
          <Alert>{find.nobody}</Alert>
        </div>
      )}
      {answer?.member && (
        <div key={answer.time} ref={focus} tabIndex={-1}>
          {show(answer.member)}
        </div>
      )}
    </>
  );
}
