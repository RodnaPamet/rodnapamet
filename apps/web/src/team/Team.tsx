'use client';

import type { FoundMember } from '@rodnapamet/contracts';
import { Alert, TextField } from '@rodnapamet/ui';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { useBehindHash } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import { Found, type FoundPaths } from './Found.tsx';
import { OnlyTeam } from './OnlyTeam.tsx';
import { TeamForm } from './TeamForm.tsx';
import type { RecordWords, TeamTexts } from './texts.ts';
import { isAccountNumber, wishOf } from './wish.ts';

/** Finds an account for somebody of our team, and everything that they may do with it. */
export function Team({
  paths,
  home,
  language,
  texts,
  words,
  missing,
}: {
  readonly paths: FoundPaths & Readonly<Record<'profile' | 'find', string>>;
  readonly home: string;
  readonly language: Locale;
  readonly texts: TeamTexts;
  readonly words: RecordWords;
  readonly missing: ComponentProps<typeof OnlyTeam>['texts'];
}) {
  return (
    <OnlyTeam profile={paths.profile} home={home} texts={missing}>
      {({ isAdmin }, onStale) => (
        <Search
          path={paths.find}
          texts={texts}
          onStale={onStale}
          show={(member) => (
            <Found
              member={member}
              isAdmin={isAdmin}
              paths={paths}
              language={language}
              texts={texts}
              words={words}
              onStale={onStale}
            />
          )}
        />
      )}
    </OnlyTeam>
  );
}

const FIELDS = ['who'];

const focus = (place: HTMLElement | null) => place?.focus();

function Search({
  path,
  texts,
  onStale,
  show,
}: {
  readonly path: string;
  readonly texts: TeamTexts;
  readonly onStale: () => void;
  readonly show: (member: FoundMember) => ReactNode;
}) {
  const number = useBehindHash();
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
            // The number comes with a link from the record. Searching stays a choice: it is written down.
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
