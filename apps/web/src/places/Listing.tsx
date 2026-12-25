import { type NameInList, Names, Parchment, Stripe } from '@rodnapamet/ui';
import { Fragment, type ReactNode } from 'react';
import { Shell } from '../shell/Shell.tsx';
import type { Place, Whole } from '../shell/site-map.ts';
import { MapOfWhole } from './MapOfWhole.tsx';

interface Section {
  readonly heading: string;
  readonly names: readonly NameInList[];
}

/** A page of names: what they have in common, where they are, and one list after the other. */
export function Listing({
  here,
  whole,
  title,
  sections,
  children,
}: {
  readonly here: Place;
  /** What the map shows. */
  readonly whole: Whole;
  readonly title: string;
  readonly sections: readonly Section[];
  readonly children: ReactNode;
}) {
  return (
    <Shell here={here}>
      <Stripe tone="red" level={1}>
        {title}
      </Stripe>
      <Parchment>
        {children}
        <MapOfWhole whole={whole} />
      </Parchment>
      {sections.map(({ heading, names }) => (
        <Fragment key={heading}>
          <Stripe tone="red">{heading}</Stripe>
          <Parchment>
            <Names names={names} />
          </Parchment>
        </Fragment>
      ))}
    </Shell>
  );
}
