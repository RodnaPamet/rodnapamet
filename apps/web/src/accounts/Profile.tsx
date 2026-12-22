'use client';

import type { OwnProfile, ProfileOutcome } from '@rodnapamet/contracts';
import { Alert } from '@rodnapamet/ui';
import { useState, type ComponentProps, type ReactNode } from 'react';
import type { Locale } from '../i18n/routing.ts';
import { isOfTeam } from '../team/OnlyTeam.tsx';
import { AboutForm, type AboutTexts } from './AboutForm.tsx';
import { Devices } from './Devices.tsx';
import { Greeting, type GreetingText } from './Greeting.tsx';
import { withDay } from './day.ts';
import { NotThere, useOwn, type MissingText } from './own.tsx';
import { rememberSignedIn } from './signed-in.ts';
import { Suspended, type SuspensionText } from './Suspended.tsx';

const focus = (place: HTMLElement | null) => place?.focus();

/** What members have told us about themselves, and where their profile is open. */
export function Profile({
  paths,
  home,
  language,
  longest,
  texts,
  suspended,
  form,
  birthday,
  devices,
  team,
  children,
}: {
  readonly paths: Readonly<Record<'profile' | 'name', string>>;
  readonly home: string;
  readonly language: Locale;
  /** How many characters a name may have. */
  readonly longest: number;
  readonly texts: Readonly<Record<MissingText | GreetingText | 'leaving' | 'tooYoung', string>>;
  readonly suspended: Readonly<Record<SuspensionText, string>>;
  readonly form: AboutTexts;
  readonly birthday: NonNullable<ComponentProps<typeof AboutForm>['birthday']>;
  readonly devices: Pick<ComponentProps<typeof Devices>, 'paths' | 'texts' | 'children'>;
  /** The page for our team, and what it is called. Nobody else sees the way there. */
  readonly team: Readonly<Record<'href' | 'title', string>>;
  /** Stands above everything until we know the name. */
  readonly children: ReactNode;
}) {
  const { own, setOwn, refresh } = useOwn<OwnProfile>(paths.profile);
  const [told, setTold] = useState<ProfileOutcome>();

  if (told === 'too_young') {
    return (
      <div tabIndex={-1} ref={focus}>
        <Alert>{texts.tooYoung}</Alert>
      </div>
    );
  }
  if (typeof own === 'string') {
    const again = () => {
      setOwn('loading');
      refresh();
    };
    return (
      <NotThere reason={own} home={home} onAgain={again} texts={texts}>
        {children}
      </NotThere>
    );
  }

  const { profile, sessions, leavesAt, suspension } = own;
  const change = (how: (now: OwnProfile) => OwnProfile) => {
    setOwn((now) => (typeof now === 'string' ? now : how(now)));
  };
  const onGone = () => {
    rememberSignedIn(false);
    setOwn('notYou');
  };
  const every = { longest, language, texts: form, onGone };
  return (
    <>
      {suspension && <Suspended suspension={suspension} language={language} texts={suspended} />}
      {leavesAt && <Alert>{withDay(texts.leaving, leavesAt, language)}</Alert>}
      {profile ? (
        <Greeting
          profile={profile}
          // Whoever has just sent the form reads on here.
          isNew={told !== undefined}
          form={{ ...every, method: 'PUT', to: paths.name }}
          texts={texts}
          onChange={(name) => {
            change((now) => ({ ...now, profile: { ...profile, name } }));
          }}
        />
      ) : (
        <>
          {children}
          <AboutForm
            {...every}
            method="POST"
            to={paths.profile}
            birthday={birthday}
            onDone={(_, answer) => {
              const { outcome } = answer as { readonly outcome: ProfileOutcome };
              if (outcome === 'too_young') rememberSignedIn(false);
              // The form stays until the answer is there.
              else refresh();
              setTold(outcome);
            }}
          />
        </>
      )}
      <Devices
        {...devices}
        home={home}
        language={language}
        sessions={sessions}
        onEnd={(stays) => {
          change((now) => ({ ...now, sessions: now.sessions.filter(stays) }));
        }}
        onGone={onGone}
      />
      {isOfTeam(own) && (
        <p>
          <a href={team.href}>{team.title}</a>
        </p>
      )}
    </>
  );
}
