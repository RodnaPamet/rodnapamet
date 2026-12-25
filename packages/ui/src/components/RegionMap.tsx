'use client';

import { useState } from 'react';
import map from '../../data/regions.json' with { type: 'json' };
import { type NameInList, Names } from './Names.tsx';
import css from './RegionMap.module.css';

export interface RegionLink {
  readonly slug: string;
  readonly name: string;
  readonly href: string;
  /** How many recordings it has, when there are any. */
  readonly count?: number;
}

/**
 * The 28 regions, each a link. The same links stand in a list below the map, because on a phone some
 * regions are smaller than a finger. Under them stand the places beyond the edge of the map.
 */
export function RegionMap({
  label,
  listLabel,
  regions,
  beyond,
  mark,
}: {
  readonly label: string;
  readonly listLabel: string;
  readonly regions: readonly RegionLink[];
  readonly beyond?: { readonly label: string; readonly names: readonly NameInList[] };
  /** One village or town, where it lies on the drawing. */
  readonly mark?: { readonly name: string; readonly at: readonly [x: number, y: number] };
}) {
  const [active, setActive] = useState<string>();
  /** Reached with the keyboard: its edge is drawn once more, because later regions cover it. */
  const [outlined, setOutlined] = useState(false);
  const places = regions.flatMap((region) => {
    const shape = map.regions.find(({ slug }) => slug === region.slug);
    return shape ? [{ ...region, ...shape }] : [];
  });
  const chosen = places.find(({ slug }) => slug === active);
  const at = ([x, y]: readonly number[]) => ({ x, y });

  return (
    <div className={css['map']}>
      <svg
        viewBox={`-6 -6 ${map.width + 12} ${map.height + 12}`}
        role="group"
        aria-label={label}
        onPointerLeave={() => {
          setActive(undefined);
        }}
      >
        {places.map(({ slug, name, href, path }) => (
          <a
            key={slug}
            href={href}
            aria-label={name}
            onPointerEnter={() => {
              setActive(slug);
            }}
            onFocus={({ currentTarget }) => {
              setActive(slug);
              setOutlined(currentTarget.matches(':focus-visible'));
            }}
            onBlur={() => {
              setActive(undefined);
              setOutlined(false);
            }}
          >
            <path d={path} />
          </a>
        ))}
        {chosen && outlined && <path d={chosen.path} className={css['outline']} />}
        {places.map(
          ({ slug, count, centre }) =>
            count !== undefined &&
            slug !== active && (
              <text key={slug} {...at(centre)} className={css['count']}>
                {count}
              </text>
            ),
        )}
        {mark && (
          <g role="img" aria-label={mark.name} className={css['mark']}>
            <circle cx={mark.at[0]} cy={mark.at[1]} r="13" />
          </g>
        )}
        {chosen && (
          <text {...at(chosen.centre)} className={css['name']} aria-hidden="true">
            {chosen.name}
          </text>
        )}
      </svg>
      <details className={css['list']}>
        <summary>{listLabel}</summary>
        <Names names={regions.map(({ slug, ...region }) => ({ id: slug, ...region }))} />
        {beyond && (
          <>
            <p>{beyond.label}</p>
            <Names names={beyond.names} />
          </>
        )}
      </details>
    </div>
  );
}
