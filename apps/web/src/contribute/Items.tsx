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
  pages: { tell, interview, shown },
  texts,
  again,
  language,
  onStale,
}: {
  readonly path: string;
  /** On which a member tells about one of them, and under which everybody sees those that are on the site. */
  readonly pages: Readonly<Record<'tell' | 'interview' | 'shown', string>>;
  readonly texts: ItemsTexts;
  readonly again: string;
  readonly language: Locale;
  readonly onStale: () => void;
}) {
  const list = usePages<OwnItemsPage>(`${path}?`, onStale);
  const items = list.parts.flatMap((part) => part.items);
  return (
    <>
      <h2>{texts.title}</h2>
      {list.state === 'resting' && items.length === 0 && <p>{texts.none}</p>}
      <ul className={css['devices']}>
        {items.map(({ id, kind, title, state, changedAt }) => (
          <li key={id}>
            <div>
              <b>
                <a href={`${kind === 'audio' ? interview : tell}#${id}`}>
                  {title ?? texts.untitled}
                </a>
              </b>
              <span>{texts.states[state]}</span>
              <small>{withDay(texts.changed, changedAt, language)}</small>
            </div>
            {state === 'published' && <a href={`${shown}/${id}`}>{texts.show}</a>}
          </li>
        ))}
      </ul>
      <Rest of={list} texts={texts} again={again} />
    </>
  );
}
