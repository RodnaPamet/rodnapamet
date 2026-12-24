import type { ReactNode } from 'react';
import css from './Facts.module.css';

/** What is known about something: a word and its answer, one below the other. */
export function Facts({
  facts,
}: {
  readonly facts: readonly { readonly name: string; readonly value: ReactNode }[];
}) {
  return (
    <dl className={css['facts']}>
      {facts.map(({ name, value }) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Shows only its title until somebody opens it, because there is much of it or few will read it. */
export function Fold({
  title,
  children,
}: {
  readonly title: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <details className={css['fold']}>
      <summary>{title}</summary>
      {children}
    </details>
  );
}
