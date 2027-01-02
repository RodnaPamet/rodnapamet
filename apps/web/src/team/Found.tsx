'use client';

import type { FoundMember } from '@rodnapamet/contracts';
import { GIBIBYTE, STAFF, type Role } from '@rodnapamet/domain';
import { Dialog, Facts, Fold, Lead, Notice, TextButton } from '@rodnapamet/ui';
import { useRef, useState, type ComponentProps } from 'react';
import { flushSync } from 'react-dom';
import { withDay } from '../accounts/day.ts';
import { Sure } from '../accounts/Sure.tsx';
import type { Locale } from '../i18n/routing.ts';
import { Age } from './Age.tsx';
import { Opening } from './Opening.tsx';
import { Recover } from './Recover.tsx';
import { Roles } from './Roles.tsx';
import { Space } from './Space.tsx';
import { Suspend } from './Suspend.tsx';
import { filled, type RecordWords, type TeamTexts } from './texts.ts';

export type FoundPaths = Readonly<
  Record<
    'open' | 'recover' | 'suspend' | 'age' | 'space' | 'role' | 'dismiss' | 'record' | 'village',
    string
  >
>;

/** Nobody makes a steward here. Whoever wants to be one applies for a place. */
const GIVEN = ['trusted', 'moderator', 'admin'] as const satisfies readonly Role[];

interface Step extends Pick<
  ComponentProps<typeof Sure>,
  'method' | 'path' | 'how' | 'button' | 'taken'
> {
  /** What the page says and shows when it is done. */
  readonly said: string;
  readonly after: FoundMember;
}

/** An account that somebody of our team has found, without a word about whose it is. */
export function Found({
  member,
  isAdmin,
  paths,
  language,
  texts,
  words,
  birthday,
  onStale,
}: {
  readonly member: FoundMember;
  readonly isAdmin: boolean;
  readonly paths: FoundPaths;
  readonly language: Locale;
  readonly texts: TeamTexts;
  readonly words: RecordWords;
  readonly birthday: ComponentProps<typeof Age>['birthday'];
  readonly onStale: () => void;
}) {
  // A search is written down, so what changes here is not looked up again.
  const [now, setNow] = useState(member);
  const [step, setStep] = useState<Step>();
  const [said, setSaid] = useState<string>();
  const [isRecovering, setIsRecovering] = useState(false);
  const place = useRef<HTMLDivElement>(null);
  const { account, lift } = texts;
  const { id, roles } = now;
  const own = (path: string) => path.replace('{id}', id);

  const end = (words: string, after: FoundMember) => {
    flushSync(() => {
      setStep(undefined);
      setNow(after);
    });
    // The button that began this goes away, and the focus would go with it.
    place.current?.focus();
    setSaid(words);
  };

  const isTeam = roles.some(({ role }) => STAFF.includes(role));
  const mayChange = !now.isYou && (isAdmin || !isTeam);
  const begin = (next: Step) => () => {
    setSaid(undefined);
    setStep(next);
  };
  const changeOfRole = (role: (typeof GIVEN)[number]): Step => {
    const isGiven = roles.some((held) => held.role === role);
    const others = roles.filter((held) => held.role !== role);
    const { give, take, giveHow, takeHow, noApp, done } = texts.roles;
    return {
      method: isGiven ? 'DELETE' : 'PUT',
      path: own(paths.role).replace('{role}', role),
      how: isGiven ? takeHow : giveHow,
      button: filled(isGiven ? take : give, { role: words.roles[role] }),
      taken: noApp,
      said: done,
      after: {
        ...now,
        roles: isGiven
          ? others
          : [
              { role, settlement: null, settlementName: null, since: new Date().toISOString() },
              ...others,
            ],
      },
    };
  };
  const dismissal = ({ settlement, settlementName }: (typeof roles)[number]): Step => {
    const place = { place: settlementName ?? settlement ?? '' };
    return {
      method: 'DELETE',
      path: own(paths.dismiss).replace('{settlement}', settlement ?? ''),
      how: filled(texts.roles.dismissHow, place),
      button: filled(texts.roles.dismiss, place),
      said: texts.roles.done,
      after: { ...now, roles: roles.filter((held) => held.settlement !== settlement) },
    };
  };

  return (
    <div ref={place} tabIndex={-1}>
      <Lead strong>{account.title}</Lead>
      <Facts
        facts={[
          { name: account.number, value: id },
          { name: account.since, value: withDay('{day}', now.since, language) },
          { name: account.state, value: stateOf(now, account, language) },
          { name: account.space, value: spaceIn(now.space, account, language) },
          {
            name: account.roles,
            value: <Roles of={now} {...{ language, texts, words }} village={paths.village} />,
          },
        ]}
      />
      {!now.isYou &&
        roles
          .filter(({ settlement }) => settlement !== null)
          .map((stewardship) => {
            const change = dismissal(stewardship);
            return (
              <div key={stewardship.settlement}>
                <TextButton onClick={begin(change)}>{change.button}</TextButton>
              </div>
            );
          })}
      <p>
        <a href={`${paths.record}#to-${id}`}>{account.acts}</a>
      </p>
      {now.isYou && <p>{account.isYou}</p>}
      {!now.isYou && (
        <Fold title={texts.opening.title}>
          <Opening path={own(paths.open)} {...{ language, texts, words, onStale }} />
        </Fold>
      )}
      {!now.isYou && !isRecovering && (
        <Fold title={texts.recovery.title}>
          <Recover
            path={own(paths.recover)}
            texts={texts}
            onDone={() => {
              setIsRecovering(true);
              end(texts.recovery.done, now);
            }}
            onStale={onStale}
          />
        </Fold>
      )}
      {!now.isYou && !mayChange && <p>{account.isTeam}</p>}
      {mayChange && !now.isSuspended && (
        <Fold title={texts.suspend.title}>
          <Suspend
            path={own(paths.suspend)}
            texts={texts}
            words={words}
            onDone={() => {
              end(texts.suspend.done, { ...now, isSuspended: true });
            }}
            onStale={onStale}
          />
        </Fold>
      )}
      {mayChange && now.isSuspended && (
        <TextButton
          onClick={begin({
            method: 'DELETE',
            path: own(paths.suspend),
            how: lift.how,
            button: lift.title,
            said: lift.done,
            after: { ...now, isSuspended: false },
          })}
        >
          {lift.title}
        </TextButton>
      )}
      {mayChange && (
        <Fold title={texts.age.title}>
          <Age
            path={own(paths.age)}
            texts={texts}
            birthday={birthday}
            language={language}
            onDone={() => {
              end(texts.age.done, now);
            }}
            onStale={onStale}
          />
        </Fold>
      )}
      {mayChange && isAdmin && (
        <Fold title={texts.space.title}>
          <Space
            path={own(paths.space)}
            now={now.space}
            texts={texts}
            onDone={(space) => {
              end(texts.space.done, { ...now, space });
            }}
            onStale={onStale}
          />
        </Fold>
      )}
      {mayChange && isAdmin && (
        <Fold title={texts.roles.title}>
          {GIVEN.map((role) => {
            const change = changeOfRole(role);
            return (
              <div key={role}>
                <TextButton onClick={begin(change)}>{change.button}</TextButton>
              </div>
            );
          })}
        </Fold>
      )}
      {step && (
        <Dialog
          title={step.button}
          closeLabel={texts.close}
          open
          onClose={() => {
            setStep(undefined);
          }}
        >
          <Sure
            {...step}
            failed={texts.failed}
            onDone={() => {
              end(step.said, step.after);
            }}
            onStale={() => {
              end(texts.changed, now);
              onStale();
            }}
          />
        </Dialog>
      )}
      <Notice>{said}</Notice>
    </div>
  );
}

function stateOf(member: FoundMember, texts: TeamTexts['account'], language: Locale): string {
  const { isSuspended, leavesAt } = member;
  const states = [
    ...(isSuspended ? [texts.suspended] : []),
    ...(leavesAt === null ? [] : [withDay(texts.leaves, leavesAt, language)]),
  ];
  return states.length > 0 ? states.join(', ') : texts.open;
}

/** How much of their space is taken. It is rounded up, so that one small picture is not nothing. */
function spaceIn(
  { used, gigabytes, until }: FoundMember['space'],
  texts: TeamTexts['account'],
  language: Locale,
): string {
  const taken = (Math.ceil((used / GIBIBYTE) * 10) / 10).toLocaleString(language);
  const words = filled(until === null ? texts.taken : texts.takenUntil, { taken, gigabytes });
  return until === null ? words : withDay(words, until, language);
}
