'use client';

import type { MissingPlaces as Page } from '@rodnapamet/contracts';
import { writePoint, type Point } from '@rodnapamet/domain';
import { useState, type ComponentProps } from 'react';
import css from '../accounts/Devices.module.css';
import { withDay } from '../accounts/day.ts';
import { Done } from '../forms/Done.tsx';
import { filled } from '../forms/filled.ts';
import { useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import type { PickerWords } from '../places/picker-words.ts';
import { PlaceLink, type PlacePages } from '../stewards/Yours.tsx';
import { Decide, type DecideTexts } from '../team/Decide.tsx';
import { OnlyTeam } from '../team/OnlyTeam.tsx';
import { Rest, usePages } from '../team/Pages.tsx';

type Place = Page['places'][number];

export interface MissingPlacesTexts extends Readonly<
  Record<
    | 'title'
    | 'none'
    | 'loading'
    | 'notLoaded'
    | 'more'
    | 'sent'
    | 'what'
    | 'near'
    | 'map'
    | 'noPoint'
    | 'source'
    | 'alike'
    | 'member',
    string
  >
> {
  readonly statuses: Readonly<Record<Place['alike'][number]['status'], string>>;
  readonly accept: DecideTexts['accept'] & { readonly done: string };
  readonly decline: DecideTexts['decline'] & { readonly done: string };
}

interface About {
  /** Of the API. The second names the place. */
  readonly paths: Readonly<Record<'waiting' | 'decide', string>>;
  /** The page of our team finds a member by the number behind the "#". */
  readonly pages: PlacePages & { readonly team: string };
  readonly texts: MissingPlacesTexts;
  readonly kinds: PickerWords['kinds'];
  readonly language: Locale;
}

/** The places that members miss, for our team. */
export function MissingPlaces({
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
  const pages = usePages<Page>(`${paths.waiting}?`, onStale);
  const all = pages.parts.flatMap(({ places }) => places);
  return (
    <section>
      <h2>{texts.title}</h2>
      {all.length === 0 && pages.state === 'resting' && <p>{texts.none}</p>}
      {all.length > 0 && (
        <ul className={css['devices']}>
          {all.map((place) => (
            <li key={place.id}>
              <One place={place} {...about} />
            </li>
          ))}
        </ul>
      )}
      <Rest of={pages} texts={texts} again={again} />
    </section>
  );
}

function One({
  place: { id, name, kind, status, near, sentAt, member, point, history, source, alike },
  paths,
  pages,
  texts,
  kinds,
  language,
  onStale,
}: About & { readonly place: Place; readonly onStale: () => void }) {
  const [answer, setAnswer] = useState<'accept' | 'decline'>();
  // The answer stands where the place stood, so that the others stay where they are.
  if (answer !== undefined) return <Done>{filled(texts[answer].done, { name })}</Done>;
  return (
    <div>
      <b>{name}</b>
      <span>{filled(texts.what, { kind: kinds[kind], status: texts.statuses[status] })}</span>
      <span>
        {texts.near} <PlaceLink of={near} pages={pages} />
      </span>
      <span>{withDay(texts.sent, sentAt, language)}</span>
      {point ? (
        <p>
          <a href={onMap(point)}>{filled(texts.map, { point: writePoint(point) })}</a>
        </p>
      ) : (
        <span>{texts.noPoint}</span>
      )}
      {history
        ?.split('\n')
        .filter((line) => line.trim() !== '')
        .map((line, number) => (
          <p key={number}>{line}</p>
        ))}
      <span>{filled(texts.source, { source })}</span>
      {alike.length > 0 && (
        <>
          <span>{texts.alike}</span>
          <ul>
            {alike.map((other) => (
              <li key={other.id}>
                <div>
                  <span>
                    <PlaceLink of={other} pages={pages} />
                    {`: ${filled(texts.what, {
                      kind: kinds[other.kind],
                      status: texts.statuses[other.status],
                    })}`}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <p>
        <a href={`${pages.team}#${member}`}>{texts.member}</a>
      </p>
      <Decide
        path={filled(paths.decide, { id })}
        name={name}
        texts={texts}
        onDone={setAnswer}
        onStale={onStale}
      />
    </div>
  );
}

/** Our own map shows only the places that it knows. This one shows houses and streets. */
function onMap({ latitude, longitude }: Point) {
  const [north, east] = [latitude.toFixed(5), longitude.toFixed(5)];
  return `https://www.openstreetmap.org/?mlat=${north}&mlon=${east}#map=15/${north}/${east}`;
}
