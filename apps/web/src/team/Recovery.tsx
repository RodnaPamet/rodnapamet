'use client';

import type { ListedRecoveries, RecoveryApproval } from '@rodnapamet/contracts';
import { RECOVERY_DAYS, type RecoveryCheck } from '@rodnapamet/domain';
import { Alert, Dialog, Facts, Fold, Lead, TextButton } from '@rodnapamet/ui';
import { useState, type ComponentProps } from 'react';
import { withDay } from '../accounts/day.ts';
import { Sure } from '../accounts/Sure.tsx';
import type { Locale } from '../i18n/routing.ts';
import { CheckField } from './CheckField.tsx';
import { Opening } from './Opening.tsx';
import { TeamForm } from './TeamForm.tsx';
import { filled, type LostTexts, type OpeningWords, type RecoveryTexts } from './texts.ts';

export type Listed = ListedRecoveries['recoveries'][number];

type Done = Pick<Listed['opened'], 'at' | 'by'> & Partial<Pick<Listed['opened'], 'check'>>;

export interface AboutRecovery {
  /** Where the server listens, with {id} in the place of the member or of the recovery. */
  readonly paths: Readonly<Record<'open' | 'approve' | 'finish' | 'drop' | 'team', string>>;
  readonly language: Locale;
  readonly texts: LostTexts;
  readonly team: RecoveryTexts;
  readonly words: OpeningWords;
  /** Nobody is signed in any more. */
  readonly onStale: () => void;
}

/** A question before something that cannot be taken back, and what to say after it. */
type Step = Pick<ComponentProps<typeof Sure>, 'method' | 'path' | 'how' | 'button' | 'taken'> & {
  readonly said: string;
};

/** A lost account that our team gives back, and everything that whoever looks may do about it. */
export function Recovery({
  recovery,
  onChange,
  ...about
}: AboutRecovery & {
  readonly recovery: Listed;
  /** Back to the list, perhaps with something to say. */
  readonly onChange: (words?: string) => void;
}) {
  const { paths, language, texts, team, onStale } = about;
  const { member, state, isYours, isOpenedByYou, objectedAt, approved, ended } = recovery;
  const [step, setStep] = useState<Step>();
  const own = (path: string) => path.replace('{id}', recovery.id);
  const mayAct = ended === null && !isYours;
  const isWanted = state === 'asked' || state === 'refused';
  const facts = [
    { name: team.account.number, value: <a href={`${paths.team}#${member}`}>{member}</a> },
    { name: texts.facts.opened, value: whoDid(recovery.opened, about) },
    ...(objectedAt === null
      ? []
      : [{ name: texts.facts.objected, value: withDay('{day}', objectedAt, language) }]),
    ...(approved ? [{ name: texts.facts.approved, value: whoDid(approved, about) }] : []),
    ...(ended ? [{ name: texts.facts.ended, value: whoDid(ended, about) }] : []),
  ];
  return (
    <>
      <p>
        <TextButton
          onClick={() => {
            onChange();
          }}
        >
          {texts.all}
        </TextButton>
      </p>
      <Lead strong>{stateOf(recovery, about)}</Lead>
      <Facts facts={facts} />
      {ended === null && isYours && <p>{texts.isYours}</p>}
      {mayAct && isWanted && isOpenedByYou && <p>{texts.isOpenedByYou}</p>}
      {mayAct && isWanted && !isOpenedByYou && (
        <Fold title={texts.approve.title}>
          <p>{texts.openFirst}</p>
          <Opening
            path={paths.open.replace('{id}', member)}
            only="recovery"
            language={language}
            texts={team}
            words={about.words}
            onStale={onStale}
          >
            <Approve
              path={own(paths.approve)}
              isRefused={state === 'refused'}
              onDone={() => {
                onChange(filled(texts.approve.done, { days: RECOVERY_DAYS }));
              }}
              {...about}
            />
          </Opening>
        </Fold>
      )}
      {mayAct && state === 'ready' && (
        <p>
          <TextButton
            onClick={() => {
              const { title, done, ...finish } = texts.finish;
              setStep({
                method: 'POST',
                path: own(paths.finish),
                button: title,
                said: done,
                ...finish,
              });
            }}
          >
            {texts.finish.title}
          </TextButton>
        </p>
      )}
      {mayAct && (
        <p>
          <TextButton
            onClick={() => {
              const { title, done, how } = texts.drop;
              setStep({ method: 'DELETE', path: own(paths.drop), button: title, said: done, how });
            }}
          >
            {texts.drop.title}
          </TextButton>
        </p>
      )}
      {step && (
        <Dialog
          title={step.button}
          closeLabel={team.close}
          open
          onClose={() => {
            setStep(undefined);
          }}
        >
          <Sure
            {...step}
            failed={team.failed}
            onDone={() => {
              onChange(step.said);
            }}
            onStale={() => {
              onChange(texts.changed);
              onStale();
            }}
          />
        </Dialog>
      )}
    </>
  );
}

const FIELDS = ['check'];

/** The second one of our team says how they know it, after they have seen the account. */
function Approve({
  path,
  isRefused,
  texts: { approve, changed },
  team,
  onDone,
  onStale,
}: Pick<AboutRecovery, 'texts' | 'team' | 'onStale'> & {
  readonly path: string;
  /** Somebody has said no. If they do it only now, the server does not take the answer. */
  readonly isRefused: boolean;
  readonly onDone: () => void;
}) {
  return (
    <>
      <p>{filled(approve.how, { days: RECOVERY_DAYS })}</p>
      {isRefused && <Alert>{approve.afterNo}</Alert>}
      <TeamForm
        path={path}
        fields={FIELDS}
        read={(entries): RecoveryApproval => ({
          check: entries.get('check') as RecoveryCheck,
          knowsObjection: isRefused,
        })}
        wrongs={{ check: team.checks.choose }}
        texts={{ ...team, gone: changed, taken: changed, ...approve }}
        onDone={onDone}
        onStale={onStale}
      >
        {(wrong) => <CheckField texts={team.checks} error={wrong['check']} />}
      </TeamForm>
    </>
  );
}

/** What it waits for, and until when, or how it ended. */
export function stateOf(
  { state, until }: Listed,
  { texts, language }: Pick<AboutRecovery, 'texts' | 'language'>,
): string {
  const words = texts.states[state];
  return until === null ? words : withDay(words, until, language);
}

/** The day, then who it was, and how they knew. Somebody whose account is gone has no name here. */
export function whoDid(
  { at, by, check }: Done,
  { team, language }: Pick<AboutRecovery, 'team' | 'language'>,
): string {
  const who = by.name ?? by.id;
  const how = check && team.checks.ways[check];
  return [withDay('{day}', at, language), who, how].filter(Boolean).join(', ');
}
