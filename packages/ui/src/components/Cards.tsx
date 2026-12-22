import type { ReactNode } from 'react';
import css from './Cards.module.css';

/** A picture in the golden frame, with what is known about it below. */
export function Frame({
  caption,
  children,
}: {
  readonly caption?: ReactNode;
  /** The picture itself. */
  readonly children: ReactNode;
}) {
  return (
    <figure className={css['frame']}>
      {children}
      {caption !== undefined && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** Things that stand side by side: recordings, photographs, places. */
export function Cards({
  label,
  children,
}: {
  /** What these are, read aloud but not shown. */
  readonly label: string;
  /** Only "Card". */
  readonly children: ReactNode;
}) {
  return (
    <ul className={css['cards']} aria-label={label}>
      {children}
    </ul>
  );
}

/** One of them. All of it leads to its page. Without a picture it shows a piece of cloth. */
export function Card({
  href,
  title,
  picture,
  kind,
  tone = 'green',
  children,
}: {
  readonly href: string;
  readonly title: string;
  /** Without words: the title says what it is. */
  readonly picture?: ReactNode;
  /** What sort of thing it is, such as "Разказ". */
  readonly kind?: string;
  readonly tone?: 'red' | 'green';
  /** A line about it: place, year. */
  readonly children?: ReactNode;
}) {
  return (
    <li className={css['card']}>
      <div className={`${css['picture']} ${picture === undefined ? css[tone] : ''}`}>
        {picture}
        {kind !== undefined && <span className={css['kind']}>{kind}</span>}
      </div>
      <a href={href}>{title}</a>
      {children !== undefined && <p>{children}</p>}
    </li>
  );
}
