'use client';

import type { OwnItemsPage } from '@rodnapamet/contracts';
import css from '../accounts/Devices.module.css';
import { withDay } from '../accounts/day.ts';
import type { Locale } from '../i18n/routing.ts';
import { Rest, usePages } from '../team/Pages.tsx';

type Item = OwnItemsPage['items'][number];

export interface ItemsTexts extends Readonly<
  Record<
    'title' | 'none' | 'untitled' | 'changed' | 'show' | 'more' | 'loading' | 'notLoaded',
    string
  >
> {
  readonly states: Readonly<Record<Item['state'], string>>;
}

/** What a member has brought or begun to bring. */
export function Items({
  path,
  page,
  shown,
  texts,
  again,
  language,
  onStale,
}: {
  readonly path: string;
  /** On which somebody tells about one of them. */
  readonly page: string;
  /** Under which everybody sees those that are on the site. */
  readonly shown: string;
  readonly texts: ItemsTexts;
  readonly again: string;
  readonly language: Locale;
  readonly onStale: () => void;
}) {
  const pages = usePages<OwnItemsPage>(`${path}?`, onStale);
  const items = pages.parts.flatMap((part) => part.items);
  return (
    <>
      <h2>{texts.title}</h2>
      {pages.state === 'resting' && items.length === 0 && <p>{texts.none}</p>}
      <ul className={css['devices']}>
        {items.map(({ id, title, state, changedAt }) => (
          <li key={id}>
            <div>
              <b>
                <a href={`${page}#${id}`}>{title ?? texts.untitled}</a>
              </b>
              <span>{texts.states[state]}</span>
              <small>{withDay(texts.changed, changedAt, language)}</small>
            </div>
            {state === 'published' && <a href={`${shown}/${id}`}>{texts.show}</a>}
          </li>
        ))}
      </ul>
      <Rest of={pages} texts={texts} again={again} />
    </>
  );
}
