'use client';

import type { ComponentProps } from 'react';
import { useBehindHash } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import { Found, type FoundPaths } from './Found.tsx';
import { OnlyTeam } from './OnlyTeam.tsx';
import { Search } from './Search.tsx';
import type { RecordWords, TeamTexts } from './texts.ts';

/** Finds an account for somebody of our team, and everything that they may do with it. */
export function Team({
  paths,
  home,
  language,
  texts,
  words,
  birthday,
  missing,
}: {
  readonly paths: FoundPaths &
    Readonly<
      Record<
        | 'profile'
        | 'find'
        | 'reviews'
        | 'reports'
        | 'deaths'
        | 'requests'
        | 'recoveries'
        | 'consents'
        | 'corrections'
        | 'stewards'
        | 'missing',
        string
      >
    >;
  readonly home: string;
  readonly language: Locale;
  readonly texts: TeamTexts;
  readonly words: RecordWords;
  readonly birthday: ComponentProps<typeof Found>['birthday'];
  readonly missing: ComponentProps<typeof OnlyTeam>['texts'];
}) {
  const number = useBehindHash();
  return (
    <OnlyTeam profile={paths.profile} home={home} texts={missing}>
      {({ isAdmin }, onStale) => (
        <>
          <Search
            path={paths.find}
            // The number comes with a link from the record.
            number={number}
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
                birthday={birthday}
                onStale={onStale}
              />
            )}
          />
          <p>
            <a href={paths.recoveries}>{texts.recoveries}</a>
          </p>
          <p>
            <a href={paths.consents}>{texts.consents}</a>
          </p>
          <p>
            <a href={paths.corrections}>{texts.corrections}</a>
          </p>
          <p>
            <a href={paths.reviews}>{texts.reviews}</a>
          </p>
          <p>
            <a href={paths.reports}>{texts.reports}</a>
          </p>
          <p>
            <a href={paths.deaths}>{texts.deaths}</a>
          </p>
          <p>
            <a href={paths.stewards}>{texts.stewards}</a>
          </p>
          <p>
            <a href={paths.missing}>{texts.missing}</a>
          </p>
          {isAdmin && (
            <p>
              <a href={paths.requests}>{texts.requests}</a>
            </p>
          )}
        </>
      )}
    </OnlyTeam>
  );
}
