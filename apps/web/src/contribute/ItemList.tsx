'use client';

import type { OwnItemsPage } from '@rodnapamet/contracts';
import type { ReactNode } from 'react';
import css from '../accounts/Devices.module.css';
import { withDay } from '../accounts/day.ts';
import type { Locale } from '../i18n/routing.ts';
import { Rest, usePages } from '../team/Pages.tsx';

export type Item = OwnItemsPage['items'][number];

export interface ItemListTexts extends Readonly<
  Record<'none' | 'untitled' | 'changed' | 'show' | 'more' | 'loading' | 'notLoaded', string>
> {
  readonly states: Readonly<Record<Item['state'], string>>;
}

/** Things that a member has brought or begun to bring, each with the way to its page. */
export function ItemList({
  path,
  pages: { tell, interview, shown },
  texts,
  again,
  language,
  onStale,
  about,
}: {
  /** With its "?" already. */
  readonly path: string;
  /** On which a member tells about one of them, and under which everybody sees those that are on the site. */
  readonly pages: Readonly<Record<'tell' | 'interview' | 'shown', string>>;
  readonly texts: ItemListTexts;
  readonly again: string;
  readonly language: Locale;
  readonly onStale: () => void;
  /** What else the page knows of one of them. */
  readonly about?: (item: Item) => ReactNode;
}) {
  const list = usePages<OwnItemsPage>(path, onStale);
  const items = list.parts.flatMap((part) => part.items);
  return (
    <>
      {list.state === 'resting' && items.length === 0 && <p>{texts.none}</p>}
      <ul className={css['devices']}>
        {items.map((item) => (
          <li key={item.id}>
            <div>
              <b>
                <a href={`${item.kind === 'audio' ? interview : tell}#${item.id}`}>
                  {item.title ?? texts.untitled}
                </a>
              </b>
              <span>{texts.states[item.state]}</span>
              <small>{withDay(texts.changed, item.changedAt, language)}</small>
              {about?.(item)}
            </div>
            {item.state === 'published' && <a href={`${shown}/${item.id}`}>{texts.show}</a>}
          </li>
        ))}
      </ul>
      <Rest of={list} texts={texts} again={again} />
    </>
  );
}
