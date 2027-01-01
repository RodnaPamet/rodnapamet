'use client';

import type { TextRestoration, TextVersions as Versions } from '@rodnapamet/contracts';
import { Fold } from '@rodnapamet/ui';
import list from '../accounts/Devices.module.css';
import { withDay } from '../accounts/day.ts';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/routing.ts';
import { Rest, usePages } from '../team/Pages.tsx';
import { TeamForm, type TeamFormTexts } from '../team/TeamForm.tsx';
import { TextChanges } from './TextChanges.tsx';
import type { PageWords } from './words.ts';

export interface TextVersionsTexts extends Readonly<
  Record<
    'title' | 'loading' | 'notLoaded' | 'more' | 'now' | 'older' | 'made' | 'restored' | 'member',
    string
  >
> {
  readonly restore: TeamFormTexts & Readonly<Record<'open' | 'about' | 'done', string>>;
}

const NOTHING: readonly string[] = [];

/** All that has stood as the text of a page, the latest first, and a way back to each of it. */
export function TextVersions({
  version,
  path,
  restore,
  team,
  texts,
  words,
  again,
  language,
  onRestored,
  onStale,
}: {
  /** The one that stands there now. */
  readonly version: number;
  /** Of the API, with the page in them. */
  readonly path: string;
  readonly restore: string;
  /** The page of our team, which finds a member by the number behind the "#". */
  readonly team: string;
  readonly texts: TextVersionsTexts;
  /** About this page. */
  readonly words: PageWords;
  readonly again: string;
  readonly language: Locale;
  readonly onRestored: (number: number) => void;
  readonly onStale: () => void;
}) {
  const pages = usePages<Versions>(`${path}?`, onStale, 'before');
  const all = pages.parts.flatMap(({ versions }) => versions);
  return (
    <section>
      <h2>{texts.title}</h2>
      {all.length > 0 && (
        <ul className={list['devices']}>
          {all.map(({ number, madeAt, isChecked, restored, changes, member }) => (
            <li key={number}>
              <div>
                <b>{filled(number === version ? texts.now : texts.older, { number })}</b>
                <span>{madeAt === null ? words.read : withDay(texts.made, madeAt, language)}</span>
                <TextChanges changes={changes} />
                {restored !== null && <span>{filled(texts.restored, { number: restored })}</span>}
                {isChecked && <span>{words.checked}</span>}
                {member !== null && (
                  <p>
                    <a href={`${team}#${member}`}>{texts.member}</a>
                  </p>
                )}
                {number !== version && (
                  <Fold title={filled(texts.restore.open, { number })}>
                    <p>{texts.restore.about}</p>
                    <TeamForm
                      path={restore}
                      fields={NOTHING}
                      read={() => ({ number, version }) satisfies TextRestoration}
                      wrongs={{}}
                      texts={{ ...texts.restore, title: filled(texts.restore.title, { number }) }}
                      onDone={() => {
                        onRestored(number);
                      }}
                      onStale={onStale}
                    >
                      {() => null}
                    </TeamForm>
                  </Fold>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Rest of={pages} texts={texts} again={again} />
    </section>
  );
}
