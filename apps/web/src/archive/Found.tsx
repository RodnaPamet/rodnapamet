'use client';

import type { ArchiveFound, FoundInArchive } from '@rodnapamet/contracts';
import { clockOf, copiesOf } from '@rodnapamet/domain';
import { Card, Cards, Invitation, Parchment, RibbonLink, Stripe, TextButton } from '@rodnapamet/ui';
import { sayDate } from '../contribute/say-date.ts';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/routing.ts';
import { Extract } from '../item/Extract.tsx';
import { nameIn } from '../places/names.ts';
import { Rest, usePages } from '../team/Pages.tsx';
import type { Option, SearchAddresses } from './SearchArchive.tsx';
import { goTo, queryOf, type Wish } from './wish.ts';
import type { SearchWords } from './words.ts';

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
  // Everybody may look, so nobody is ever asked who they are.
  const list = usePages<ArchiveFound>(`${addresses.items}?${query}`, () => undefined, 'page');
  const [first] = list.parts;
  const { typed, ...choices } = wish;

  /** In words, because the fields in which somebody chose may be folded. */
  const limits = first && [
    wish.family,
    kinds.find(({ id }) => id === wish.kind)?.name,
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
        {first?.count === 0 && query === '' && (
          <Invitation
            title={words.empty.title}
            action={<RibbonLink href={addresses.add}>{words.empty.action}</RibbonLink>}
          >
            {words.empty.text}
          </Invitation>
        )}
        {first && query !== '' && <p role="status">{sayCount(first, words)}</p>}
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
  item: { id, kind, title, settlements, date, dated, seconds, picture, extract },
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
  const sort = [kinds.find((each) => each.id === kind)?.name, seconds !== null && clockOf(seconds)];
  const about = [
    ...settlements.map((settlement) => nameIn(locale, settlement)),
    date ? sayDate(date.edtf, words.dates, locale) : dated,
  ];
  const view = (name: string) => `${addresses.items}/${id}/pages/1/views/${name}`;
  const copies = picture ? copiesOf(picture).filter(({ name }) => name !== 'large') : [];
  return (
    <Card
      href={`${addresses.item}/${id}`}
      title={title}
      kind={sort.filter(Boolean).join(' ')}
      tone="red"
      picture={
        picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- Our copies have the right size already.
          <img
            src={view('small')}
            srcSet={copies.map(({ name, width }) => `${view(name)} ${String(width)}w`).join(', ')}
            sizes="(width < 560px) 90vw, 260px"
            alt=""
            loading="lazy"
          />
        ) : undefined
      }
    >
      {about.filter(Boolean).join(', ')}
      {extract && (
        <span style={{ display: 'block' }}>
          <Extract parts={extract.parts} />
        </span>
      )}
    </Card>
  );
}
