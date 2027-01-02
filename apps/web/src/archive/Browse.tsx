'use client';

import type { ArchiveTotals } from '@rodnapamet/contracts';
import { Fold, Parchment, Stripe } from '@rodnapamet/ui';
import { type CSSProperties, useState } from 'react';
import { rememberSignedIn } from '../accounts/signed-in.ts';
import { ask } from '../forms/ask.ts';
import { filled } from '../forms/filled.ts';
import { RESULTS } from './results.ts';
import type { Option } from './SearchArchive.tsx';
import { queryOf, type Wish } from './wish.ts';
import type { SearchWords } from './words.ts';

/** In as many columns as there is room for. Here and not in a style file, for the reason given at Fold. */
const LIST: CSSProperties = {
  margin: 0,
  padding: '0 0 12px',
  columns: '11em',
  listStyle: 'none',
};
const LINK: CSSProperties = {
  display: 'inline-grid',
  placeItems: 'center',
  minHeight: 'var(--rp-space-target)',
};

interface Counted {
  readonly count: number;
  readonly isMore: boolean;
}

/** A part of the archive, and what to look for to see all of it. */
interface Part {
  readonly name: string;
  readonly wish: Wish;
  /** Nothing if it is empty, or if we do not know it. */
  readonly counted: Counted | undefined;
}

/** Leads through the archive without a word to look for. What there is, is counted once somebody wants to see it. */
export function Browse({
  words,
  areas,
  decades,
  from,
}: {
  readonly words: SearchWords;
  /** All regions and lands, by their names in addresses. */
  readonly areas: readonly Option[];
  /** The first years of those that the archive offers even before it has something from them. */
  readonly decades: readonly number[];
  /** Under which our server counts. */
  readonly from: string;
}) {
  const [totals, setTotals] = useState<ArchiveTotals | 'asking' | 'failed'>();
  const counts = typeof totals === 'object' ? totals : undefined;
  const { browse } = words;

  const count = () => {
    if (totals !== undefined && totals !== 'failed') return;
    setTotals('asking');
    void ask('GET', from).then((answer) => {
      if (answer.outcome === 'notYou') rememberSignedIn(false);
      setTotals(answer.outcome === 'done' ? (answer.body as ArchiveTotals) : 'failed');
    });
  };

  const years = new Set([...decades, ...(counts?.decades ?? []).map((decade) => decade.from)]);
  const groups: readonly { readonly title: string; readonly parts: readonly Part[] }[] = [
    {
      title: browse.areas,
      parts: areas.map(({ id, name }) => ({
        ...{ name, wish: { area: id } },
        counted: counts?.areas.find(({ slug }) => slug === id),
      })),
    },
    {
      title: browse.decades,
      parts: [...years]
        .sort((one, other) => one - other)
        .map((first) => ({
          name: filled(browse.decade, { from: first, to: first + 9 }),
          wish: { from: String(first), to: String(first + 9) },
          counted: counts?.decades.find((decade) => decade.from === first),
        })),
    },
    {
      title: browse.collections,
      parts: [
        ...Object.entries(browse.kinds).map(([kind, name]) => ({
          ...{ name, wish: { kind } },
          counted: counts?.kinds.find((each) => each.kind === kind),
        })),
        ...Object.entries(words.forms).map(([form, name]) => ({
          ...{ name, wish: { form } },
          counted: counts?.forms.find((each) => each.form === form),
        })),
      ],
    },
  ];

  return (
    <>
      <Stripe tone="red">{browse.title}</Stripe>
      <Parchment>
        {groups.map(({ title, parts }) => (
          <Fold key={title} title={title} onOpen={count}>
            {totals === 'asking' && <p role="status">{words.loading}</p>}
            {/* Without the numbers one can still look around. */}
            {totals === 'failed' && <Parts {...{ parts, words }} />}
            {counts && <Parts parts={parts.filter(({ counted }) => counted)} words={words} />}
          </Fold>
        ))}
      </Parchment>
    </>
  );
}

function Parts({
  parts,
  words: { browse },
}: {
  readonly parts: readonly Part[];
  readonly words: SearchWords;
}) {
  if (parts.length === 0) return <p>{browse.nothing}</p>;
  return (
    <ul style={LIST}>
      {parts.map(({ name, wish, counted }) => (
        <li key={name}>
          <a href={`?${queryOf(wish)}#${RESULTS}`} style={LINK}>
            {name}
          </a>
          {counted &&
            ` (${counted.isMore ? filled(browse.over, { count: counted.count }) : String(counted.count)})`}
        </li>
      ))}
    </ul>
  );
}
