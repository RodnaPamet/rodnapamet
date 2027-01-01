'use client';

import type { OwnProfile, ProfileOutcome } from '@rodnapamet/contracts';
import { Alert } from '@rodnapamet/ui';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { takeFocus } from '../forms/focus.ts';
import type { Locale } from '../i18n/routing.ts';
import { isOfTeam } from '../team/OnlyTeam.tsx';
import { AboutForm, type AboutTexts } from './AboutForm.tsx';
import { Devices } from './Devices.tsx';
import { Greeting, type GreetingText } from './Greeting.tsx';
import { withDay } from './day.ts';
import { NotThere, useOwn, type MissingText } from './own.tsx';
import { rememberSignedIn } from './signed-in.ts';
import { Suspended, type SuspensionText } from './Suspended.tsx';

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
  items,
  team,
  news,
  children,
}: {
  readonly paths: Readonly<Record<'profile' | 'name', string>>;
  readonly home: string;
  readonly language: Locale;
  /** How many characters a name may have. */
  readonly longest: number;
  readonly texts: Readonly<
    Record<MissingText | GreetingText | 'leaving' | 'tooYoung' | 'tooYoungToStay', string>
  >;
  readonly suspended: Readonly<Record<SuspensionText, string>>;
  readonly form: AboutTexts;
  readonly birthday: NonNullable<ComponentProps<typeof AboutForm>['birthday']>;
  readonly devices: Pick<ComponentProps<typeof Devices>, 'paths' | 'texts' | 'children'>;
  /** The page of what somebody gives to the archive, and what it is called. */
  readonly items: Readonly<Record<'href' | 'title', string>>;
  /** The page for our team, and what it is called. Nobody else sees the way there. */
  readonly team: Readonly<Record<'href' | 'title', string>>;
  /** For whoever had a profile on the old site, before they go on in this one. */
  readonly news: ReactNode;
  /** Stands above everything until we know the name. */
  readonly children: ReactNode;
}) {
  const { own, setOwn, refresh } = useOwn<OwnProfile>(paths.profile);
  const [told, setTold] = useState<ProfileOutcome>();

  // Whoever comes from the old site gets two weeks to put a wrong date right.
  if (told?.outcome === 'too_young') {
    return (
      <div tabIndex={-1} ref={takeFocus}>
        <Alert>{told.leavesAt ? texts.tooYoungToStay : texts.tooYoung}</Alert>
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

  const { profile, broughtOver, sessions, leavesAt, suspension } = own;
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
          {broughtOver && news}
          <AboutForm
            {...every}
            {...(broughtOver?.name && { name: broughtOver.name })}
            method="POST"
            to={paths.profile}
            birthday={birthday}
            onDone={(_, answer) => {
              const now = answer as ProfileOutcome;
              // The form stays until the answer is there.
              if (now.outcome === 'filled_in') refresh();
              else if (!now.leavesAt) rememberSignedIn(false);
              setTold(now);
            }}
          />
        </>
      )}
      {profile && (
        <p>
          <a href={items.href}>{items.title}</a>
        </p>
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
