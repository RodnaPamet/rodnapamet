'use client';

import type { StewardApplications } from '@rodnapamet/contracts';
import { useState, type ComponentProps } from 'react';
import css from '../accounts/Devices.module.css';
import { withDay } from '../accounts/day.ts';
import { Done } from '../forms/Done.tsx';
import { filled } from '../forms/filled.ts';
import { useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import { Decide, type DecideTexts } from '../team/Decide.tsx';
import { OnlyTeam } from '../team/OnlyTeam.tsx';
import { Rest, usePages } from '../team/Pages.tsx';
import { PlaceName, type PlacePages } from './Yours.tsx';

type Application = StewardApplications['applications'][number];

export interface ApplicationsTexts extends Readonly<
  Record<
    | 'title'
    | 'none'
    | 'loading'
    | 'notLoaded'
    | 'more'
    | 'sent'
    | 'shownAs'
    | 'notShown'
    | 'alone'
    | 'others'
    | 'yours'
    | 'member',
    string
  >
> {
  readonly accept: DecideTexts['accept'] & { readonly done: string };
  readonly decline: DecideTexts['decline'] & { readonly done: string };
}

interface About {
  /** Of the API. The second names the application. */
  readonly paths: Readonly<Record<'waiting' | 'decide', string>>;
  /** The page of our team finds a member by the number behind the "#". */
  readonly pages: PlacePages & { readonly team: string };
  readonly texts: ApplicationsTexts;
  readonly language: Locale;
}

/** The people who want to look after the archive of a place, for our team. */
export function Applications({
  missing,
  profile,
  home,
  ...about
}: About & {
  readonly missing: ComponentProps<typeof OnlyTeam>['texts'];
} & Pick<ComponentProps<typeof OnlyTeam>, 'profile' | 'home'>) {
  const works = useWorks();
  if (!works) return null;
  return (
    <OnlyTeam profile={profile} home={home} texts={missing}>
      {(_, onStale) => <All {...about} again={missing.again} onStale={onStale} />}
    </OnlyTeam>
  );
}

function All({
  again,
  ...about
}: About & { readonly again: string; readonly onStale: () => void }) {
  const { paths, texts, onStale } = about;
  const pages = usePages<StewardApplications>(`${paths.waiting}?`, onStale);
  const all = pages.parts.flatMap(({ applications }) => applications);
  return (
    <section>
      <h2>{texts.title}</h2>
      {all.length === 0 && pages.state === 'resting' && <p>{texts.none}</p>}
      {all.length > 0 && (
        <ul className={css['devices']}>
          {all.map((application) => (
            <li key={application.id}>
              <One application={application} {...about} />
            </li>
          ))}
        </ul>
      )}
      <Rest of={pages} texts={texts} again={again} />
    </section>
  );
}

function One({
  application: { id, place, member, isYours, why, shownAs, sentAt, stewards },
  paths,
  pages,
  texts,
  language,
  onStale,
}: About & { readonly application: Application; readonly onStale: () => void }) {
  const [answer, setAnswer] = useState<'accept' | 'decline'>();
  // The answer stands where the application stood, so that the others keep their places.
  if (answer !== undefined) return <Done>{filled(texts[answer].done, { name: place.name })}</Done>;
  return (
    <div>
      <PlaceName of={place} pages={pages} />
      <span>{withDay(texts.sent, sentAt, language)}</span>
      <span>{stewards === 0 ? texts.alone : filled(texts.others, { count: stewards })}</span>
      {why
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map((line, number) => (
          <p key={number}>{line}</p>
        ))}
      <span>{shownAs === null ? texts.notShown : filled(texts.shownAs, { name: shownAs })}</span>
      {isYours ? (
        <p>{texts.yours}</p>
      ) : (
        <>
          <p>
            <a href={`${pages.team}#${member}`}>{texts.member}</a>
          </p>
          <Decide
            path={filled(paths.decide, { id })}
            name={place.name}
            texts={texts}
            onDone={setAnswer}
            onStale={onStale}
          />
        </>
      )}
    </div>
  );
}
