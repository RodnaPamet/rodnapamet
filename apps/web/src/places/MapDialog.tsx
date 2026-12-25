'use client';

import type { MunicipalityOnMap, PlaceOnMap, PlacesOnMap } from '@rodnapamet/contracts';
import { FullScreen, LargeMap, type MapContent } from '@rodnapamet/ui';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { ask } from '../forms/ask.ts';
import type { Locale } from '../i18n/routing.ts';
import { MAP_FILES } from '../map-files.ts';
import type { Whole } from '../shell/site-map.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

/** Only who opens the map needs these words, so they are not among the others. */
const TEXTS = { bg, en } satisfies Record<Locale, unknown>;

/** What the map shows first: a region or a land, one municipality of it, or one settlement there. */
export interface MapView {
  readonly whole: Whole;
  readonly municipality?: string | undefined;
  /** Its number. */
  readonly settlement?: string | undefined;
}

/**
 * What the addresses of all regions begin with, of all lands, and so on. To know it by itself this
 * part would need the list of all our addresses, which every other page would then load as well.
 */
type Folders = Readonly<Record<Whole['kind'] | 'town' | 'village', string>>;

type Found = readonly [PlaceOnMap, MunicipalityOnMap];

interface Loaded extends MapContent {
  readonly byId: ReadonlyMap<string, Found>;
}

async function load(
  address: string,
  { whole, municipality, settlement }: MapView,
): Promise<Loaded> {
  const answer = await ask('GET', address);
  if (answer.outcome !== 'done') throw new Error(answer.outcome);
  const { municipalities } = answer.body as PlacesOnMap;
  const chosen = municipalities.filter(
    (one) =>
      one.whole.kind === whole.kind &&
      one.whole.slug === whole.slug &&
      (municipality === undefined || one.slug === municipality),
  );
  const drawn = ({ kind, ...place }: PlaceOnMap) => ({ ...place, isTown: kind === 'town' });
  const found = municipalities.flatMap((one) =>
    one.places.map((place): [string, Found] => [place.id, [place, one]]),
  );
  return {
    places: found.map(([, [place]]) => drawn(place)),
    first: chosen.flatMap(({ places }) =>
      places.filter(({ id }) => settlement === undefined || id === settlement).map(drawn),
    ),
    chosen: chosen.map(({ id }) => id),
    byId: new Map(found),
  };
}

/** The large map over the whole screen. It asks for the places when it appears. */
export function MapDialog({
  address,
  folders,
  locale,
  title,
  label,
  view,
  credits,
  onClose,
}: {
  /** Where our server lists the places. */
  readonly address: string;
  readonly folders: Folders;
  readonly locale: Locale;
  readonly title: string;
  readonly label: string;
  readonly view: MapView;
  readonly credits: ReactNode;
  readonly onClose: () => void;
}) {
  const t = TEXTS[locale];
  const [content] = useState(() => {
    const places = load(address, view);
    // The map says so when they do not come, but it is not there to hear of it yet.
    places.catch(() => undefined);
    return places;
  });
  const [found, setFound] = useState<Found>();
  const pick = useCallback(
    (id: string | undefined) => {
      const show = ({ byId }: Loaded) => {
        setFound(id === undefined ? undefined : byId.get(id));
      };
      // When the places do not come there is nothing to show, and the map says so.
      void content.then(show, () => undefined);
    },
    [content],
  );
  useEffect(() => {
    pick(view.settlement);
  }, [pick, view.settlement]);
  return (
    <FullScreen open title={title} closeLabel={t.close} onClose={onClose}>
      <LargeMap
        tiles={`${MAP_FILES}/tiles/{z}/{x}/{y}.pbf`}
        content={content}
        words={{ ...t, label }}
        picked={found?.[0].id}
        onPick={pick}
        credits={credits}
      >
        {found && <Card found={found} folders={folders} locale={locale} />}
      </LargeMap>
    </FullScreen>
  );
}

function Card({
  found: [place, { country, name, slug, whole }],
  folders,
  locale,
}: {
  readonly found: Found;
  readonly folders: Folders;
  readonly locale: Locale;
}) {
  const { kinds, municipality: titles } = TEXTS[locale];
  const title = country in titles ? titles[country as keyof typeof titles] : titles.other;
  return (
    <>
      <p>
        <strong>
          <a href={`${folders[place.kind === 'town' ? 'town' : 'village']}/${place.id}`}>
            {place.name}
          </a>
        </strong>
      </p>
      <p>{kinds[place.status === 'existing' ? place.kind : 'former']}</p>
      <p>
        <a href={`${folders[whole.kind]}/${whole.slug}/${slug}`}>
          {title.replace('{name}', () => name)}
        </a>
      </p>
    </>
  );
}
