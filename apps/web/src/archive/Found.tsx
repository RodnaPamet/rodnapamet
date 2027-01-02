'use client';

import type { ArchiveFound, FoundInArchive } from '@rodnapamet/contracts';
import { Cards, Invitation, Parchment, RibbonLink, Stripe, TextButton } from '@rodnapamet/ui';
import { rememberSignedIn } from '../accounts/signed-in.ts';
import { sayDate } from '../contribute/say-date.ts';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/routing.ts';
import { Extract } from '../item/Extract.tsx';
import { nameIn } from '../places/names.ts';
import { Rest, usePages } from '../team/Pages.tsx';
import { ItemCard } from './ItemCard.tsx';
import type { Option, SearchAddresses } from './SearchArchive.tsx';
import { goTo, queryOf, type Wish } from './wish.ts';
import type { SearchWords } from './words.ts';

/** Somebody was signed in here, and is no longer. The page then says what it says to visitors. */
const askWhoItIs = () => {
  rememberSignedIn(false);
};

/** What the archive has of it, or the newest if somebody looks for nothing. */
export function Found({
  wish,
  locale,
  words,
  kinds,
  areas,
  addresses,
}: {
  readonly wish: Wish;
  readonly locale: Locale;
  readonly words: SearchWords;
  readonly kinds: readonly Option[];
  readonly areas: readonly Option[];
  readonly addresses: SearchAddresses;
}) {
  const query = queryOf(wish);
  const list = usePages<ArchiveFound>(`${addresses.items}?${query}`, askWhoItIs, 'page');
  const [first] = list.parts;
  const { typed, ...choices } = wish;
  // Then it is no wrong word: nobody has brought anything of that kind yet.
  const isEmpty = first?.count === 0 && !typed && !wish.family;

  /** In words, because the fields in which somebody chose may be folded. */
  const limits = first && [
    wish.family,
    kinds.find(({ id }) => id === wish.kind)?.name,
    Object.entries(words.forms).find(([id]) => id === wish.form)?.[1],
    first.place && nameIn(locale, first.place),
    areas.find(({ id }) => id === wish.area)?.name ?? (first.area && nameIn(locale, first.area)),
    wish.from && filled(words.since, { year: wish.from }),
    wish.to && filled(words.until, { year: wish.to }),
  ];
  const names = (limits ?? []).filter(Boolean).join('; ');
  const items = list.parts.flatMap((part) => part.items);

  return (
    <>
      <Stripe tone="red">{query === '' ? words.newest : words.found}</Stripe>
      <Parchment>
        {first && Object.keys(choices).length > 0 && (
          <p>
            {names && `${filled(words.limits, { names })} `}
            <TextButton
              onClick={() => {
                goTo({ typed: typed ?? '' });
              }}
            >
              {words.unlimited}
            </TextButton>
          </p>
        )}
        {first && query !== '' && (
          <p role="status">{isEmpty ? words.browse.nothing : sayCount(first, words)}</p>
        )}
        {isEmpty && (
          <Invitation
            title={query === '' ? words.empty.title : words.browse.invitation}
            action={<RibbonLink href={addresses.add}>{words.empty.action}</RibbonLink>}
          >
            {words.empty.text}
          </Invitation>
        )}
        {items.length > 0 && (
          <Cards label={words.found}>
            {items.map((item) => (
              <Entry key={item.id} {...{ item, locale, words, kinds, addresses }} />
            ))}
          </Cards>
        )}
        <Rest of={list} texts={words} again={words.again} />
      </Parchment>
    </>
  );
}

function sayCount({ count, isMore }: ArchiveFound, words: SearchWords): string {
  if (count === 0) return words.none;
  return filled(isMore ? words.moreThan : words.count, { count });
}

function Entry({
  item,
  locale,
  words,
  kinds,
  addresses,
}: {
  readonly item: FoundInArchive;
  readonly locale: Locale;
  readonly words: SearchWords;
  readonly kinds: readonly Option[];
  readonly addresses: SearchAddresses;
}) {
  const { kind, settlements, date, dated, extract } = item;
  const about = [
    ...settlements.map((settlement) => nameIn(locale, settlement)),
    date ? sayDate(date.edtf, words.dates, locale) : dated,
  ];
  return (
    <ItemCard {...{ item, addresses }} kind={kinds.find(({ id }) => id === kind)?.name}>
      {about.filter(Boolean).join(', ')}
      {extract && (
        <span style={{ display: 'block' }}>
          <Extract parts={extract.parts} />
        </span>
      )}
    </ItemCard>
  );
}
