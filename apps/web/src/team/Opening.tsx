'use client';

import type { OpenedMember } from '@rodnapamet/contracts';
import {
  ACT_RECORD_YEARS,
  containsEgn,
  OPENING_PURPOSES,
  REASON_LENGTH,
  type OpeningPurpose,
} from '@rodnapamet/domain';
import { Alert, Facts, SelectField, TextArea } from '@rodnapamet/ui';
import { useState, type ReactNode } from 'react';
import { withDay } from '../accounts/day.ts';
import type { Locale } from '../i18n/routing.ts';
import { Roles } from './Roles.tsx';
import { TeamForm } from './TeamForm.tsx';
import { filled, type OpeningTexts, type OpeningWords } from './texts.ts';

const FIELDS = ['purpose', 'reason'];

const focus = (place: HTMLElement | null) => place?.focus();

interface About {
  readonly language: Locale;
  readonly texts: OpeningTexts;
  readonly words: OpeningWords;
  /** What comes after everything that we have about the member. */
  readonly children?: ReactNode;
}

/** Asks why, and only then shows who somebody is. */
export function Opening({
  path,
  only,
  onStale,
  ...about
}: About & {
  readonly path: string;
  /** What the page is for. Without it one chooses. */
  readonly only?: OpeningPurpose;
  readonly onStale: () => void;
}) {
  const { texts, words } = about;
  const [member, setMember] = useState<OpenedMember>();
  if (member) return <Opened member={member} {...about} />;
  const { opening } = texts;
  return (
    <TeamForm
      path={path}
      fields={FIELDS}
      read={(entries) => {
        const reason = entries.get('reason') as string;
        return containsEgn(reason)
          ? ['reason']
          : { purpose: only ?? entries.get('purpose'), reason };
      }}
      wrongs={opening.wrong}
      texts={{ ...texts, taken: texts.failed, ...opening }}
      onDone={(answer) => {
        setMember(answer as OpenedMember);
      }}
      onStale={onStale}
    >
      {(wrong) => (
        <>
          {only === undefined && (
            <SelectField label={opening.purpose} name="purpose" autoComplete="off">
              {OPENING_PURPOSES.map((purpose) => (
                <option key={purpose} value={purpose}>
                  {words.purposes[purpose]}
                </option>
              ))}
            </SelectField>
          )}
          <TextArea
            label={opening.reason}
            name="reason"
            autoComplete="off"
            required
            rows={3}
            minLength={REASON_LENGTH.min}
            maxLength={REASON_LENGTH.max}
            hint={filled(opening.reasonHint, {
              count: REASON_LENGTH.min,
              years: ACT_RECORD_YEARS,
            })}
            error={wrong['reason']}
          />
        </>
      )}
    </TeamForm>
  );
}

const PROVIDERS = { google: 'Google', apple: 'Apple' } as const;

/** What we have about the member. It is gone from the screen with the next search. */
function Opened({
  member,
  language,
  texts,
  words,
  children,
}: About & { readonly member: OpenedMember }) {
  const { opened } = texts;
  const { entrance, recovery, suspension } = member;
  const facts: readonly (readonly [name: string, value: ReactNode])[] = [
    [opened.name, member.name ?? opened.none],
    [opened.age, opened.ages[member.age]],
    [opened.email, member.email ?? opened.none],
    [opened.phone, member.phone ?? opened.none],
    [opened.language, opened.languages[member.language]],
    [
      opened.used,
      member.lastUsedAt === null ? opened.notUsed : withDay('{day}', member.lastUsedAt, language),
    ],
    [opened.byWord, entrance.hasPassword ? opened.has : opened.none],
    [
      opened.app,
      entrance.appSince === null
        ? opened.none
        : withDay(opened.appSince, entrance.appSince, language),
    ],
    [opened.codes, entrance.recoveryCodesLeft],
    [opened.passkeys, entrance.passkeys],
    [
      opened.providers,
      entrance.providers.map((provider) => PROVIDERS[provider]).join(', ') || opened.none,
    ],
    [texts.account.roles, <Roles key="roles" of={member} {...{ language, texts, words }} />],
  ];
  return (
    // It takes the place of the form in which the focus was.
    <div ref={focus} tabIndex={-1}>
      {member.isDeathReported && <Alert>{opened.death}</Alert>}
      <Facts
        facts={[
          ...facts.map(([name, value]) => ({ name, value })),
          ...(recovery ? [{ name: opened.recovery, value: recovery.email ?? recovery.phone }] : []),
          ...(suspension
            ? [
                {
                  name: opened.suspension,
                  value: (
                    <>
                      {suspension.until === null
                        ? opened.noEnd
                        : withDay(opened.until, suspension.until, language)}
                      {`, ${words.grounds[suspension.ground]}, ${words.causes[suspension.cause]}`}
                      {suspension.explanation.split(/\s*\n\s*/u).map((part, at) => (
                        <p key={at}>{part}</p>
                      ))}
                    </>
                  ),
                },
              ]
            : []),
        ]}
      />
      {children}
    </div>
  );
}
