'use client';

import type { StandingConsent } from '@rodnapamet/contracts';
import { Lead, TextField } from '@rodnapamet/ui';
import { useState, type ComponentProps } from 'react';
import { ConsentList, type ListWords } from '../consents/ConsentList.tsx';
import { OnlyTeam } from './OnlyTeam.tsx';
import { ReasonField, reasonIn } from './ReasonField.tsx';
import { TeamForm } from './TeamForm.tsx';
import type { CallerTexts, TeamTexts } from './texts.ts';
import { consentsWishOf } from './wish.ts';

const FIELDS = ['who', 'reason'];

const focus = (place: HTMLElement | null) => place?.focus();

/** What somebody who calls us has agreed to, and the way back from it. Every search is written down. */
export function Callers({
  paths,
  home,
  language,
  texts,
  team,
  list,
  missing,
}: {
  readonly paths: Readonly<Record<'profile' | 'find' | 'takeBack', string>>;
  readonly home: string;
  readonly language: ComponentProps<typeof ConsentList>['language'];
  readonly texts: CallerTexts;
  readonly team: Pick<TeamTexts, 'failed' | 'gone' | 'tooMany'>;
  readonly list: ListWords;
  readonly missing: ComponentProps<typeof OnlyTeam>['texts'];
}) {
  /** Counted, because the same consents found again start from their beginning. */
  const [answer, setAnswer] = useState<{ time: number; consents: readonly StandingConsent[] }>();
  const remove = (id: string) => {
    setAnswer(
      (last) => last && { ...last, consents: last.consents.filter((consent) => consent.id !== id) },
    );
  };
  return (
    <OnlyTeam profile={paths.profile} home={home} texts={missing}>
      {(_viewer, onStale) => (
        <>
          <TeamForm
            path={paths.find}
            fields={FIELDS}
            read={(entries) => {
              const wish = consentsWishOf(entries.get('who') as string);
              const reason = reasonIn(entries);
              return wish && reason !== undefined
                ? { ...wish, reason }
                : [...(wish ? [] : ['who']), ...(reason === undefined ? ['reason'] : [])];
            }}
            wrongs={texts.wrong}
            texts={{ ...team, taken: team.failed, ...texts }}
            onDone={(body) => {
              const { consents } = body as { consents: readonly StandingConsent[] };
              setAnswer((last) => ({ time: (last?.time ?? 0) + 1, consents }));
            }}
            onStale={onStale}
          >
            {(wrong) => (
              <>
                <TextField
                  label={texts.who}
                  name="who"
                  autoComplete="off"
                  spellCheck={false}
                  required
                  maxLength={254}
                  hint={texts.whoHint}
                  error={wrong['who']}
                />
                <ReasonField texts={texts} wrong={wrong['reason']} />
              </>
            )}
          </TeamForm>
          {answer && (
            <div key={answer.time} ref={focus} tabIndex={-1}>
              <ConsentList
                consents={answer.consents}
                language={language}
                requestFor={(id) => ({
                  method: 'DELETE',
                  path: paths.takeBack.replace('{id}', id),
                })}
                itemPage={list.itemPage}
                texts={{ ...list.texts, none: texts.none }}
                onTaken={remove}
                onStale={(id) => {
                  remove(id);
                  onStale();
                }}
              >
                {answer.consents.length > 0 && <Lead>{texts.found}</Lead>}
              </ConsentList>
            </div>
          )}
        </>
      )}
    </OnlyTeam>
  );
}
