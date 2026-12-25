'use client';

import type { OpenedPlacePage, PlaceVersions, RestorationWish } from '@rodnapamet/contracts';
import { differences } from '@rodnapamet/domain';
import { Fold } from '@rodnapamet/ui';
import css from '../accounts/Devices.module.css';
import { withDay } from '../accounts/day.ts';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/routing.ts';
import { Rest, usePages } from '../team/Pages.tsx';
import { TeamForm, type TeamFormTexts } from '../team/TeamForm.tsx';
import { Changes, type ChangesTexts } from './Changes.tsx';
import type { NameWords } from './words.ts';

export interface VersionsTexts {
  readonly title: string;
  readonly none: string;
  readonly loading: string;
  readonly notLoaded: string;
  readonly more: string;
  readonly now: string;
  readonly older: string;
  readonly made: string;
  readonly source: string;
  readonly restored: string;
  readonly first: string;
  readonly restore: TeamFormTexts & Readonly<Record<'open' | 'about' | 'done', string>>;
}

const NOTHING: readonly string[] = [];

type Version = PlaceVersions['versions'][number];

/** Everything that the page of a place has said, the latest first, and a way back to each of it. */
export function Versions({
  page,
  path,
  restore,
  texts,
  changes,
  words,
  again,
  language,
  onRestored,
  onStale,
}: {
  /** As it is now. */
  readonly page: OpenedPlacePage;
  /** Of the API, with the place in them. */
  readonly path: string;
  readonly restore: string;
  readonly texts: VersionsTexts;
  readonly changes: ChangesTexts;
  readonly words: NameWords;
  readonly again: string;
  readonly language: Locale;
  readonly onRestored: (number: number) => void;
  readonly onStale: () => void;
}) {
  const pages = usePages<PlaceVersions>(`${path}?`, onStale, 'before');
  const all = pages.parts.flatMap(({ versions }) => versions);
  // What the last of them changed is known once the one before it is there.
  const shown = pages.parts.at(-1)?.next ? all.slice(0, -1) : all;
  return (
    <section>
      <h2>{texts.title}</h2>
      {all.length === 0 && pages.state === 'resting' && <p>{texts.none}</p>}
      {shown.length > 0 && (
        <ul className={css['devices']}>
          {shown.map((version, index) => {
            const { number, madeAt, facts } = version;
            const before = all[index + 1];
            const isNow = number === page.version;
            const back = differences(page.facts, facts);
            return (
              <li key={number}>
                <div>
                  <b>{filled(isNow ? texts.now : texts.older, { number })}</b>
                  <span>{withDay(texts.made, madeAt, language)}</span>
                  {before && (
                    <Changes
                      changes={differences(before.facts, facts)}
                      texts={changes}
                      words={words}
                    />
                  )}
                  <span>{reasonOf(version, texts)}</span>
                  {/* A version can say again what an older one said. */}
                  {Object.keys(back).length > 0 && (
                    <Fold title={filled(texts.restore.open, { number })}>
                      <p>{texts.restore.about}</p>
                      <Changes changes={back} texts={changes} words={words} />
                      <TeamForm
                        path={restore}
                        fields={NOTHING}
                        read={() => ({ number, version: page.version }) satisfies RestorationWish}
                        wrongs={{}}
                        texts={{
                          ...texts.restore,
                          title: filled(texts.restore.title, { number }),
                        }}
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
            );
          })}
        </ul>
      )}
      <Rest of={pages} texts={texts} again={again} />
    </section>
  );
}

function reasonOf({ source, restored }: Version, texts: VersionsTexts): string {
  if (source !== null) return filled(texts.source, { source });
  return restored === null ? texts.first : filled(texts.restored, { number: restored });
}
