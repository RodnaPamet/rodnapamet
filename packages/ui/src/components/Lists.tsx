import type { ReactNode } from 'react';
import css from './Lists.module.css';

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

export interface Row {
  readonly href: string;
  readonly name: string;
  /** Tells it apart from others with this name. */
  readonly about?: string;
  /** Stands at the end of the line, such as a number of recordings. */
  readonly end?: string;
}

/** A long list in which one looks for a name: villages, families, people. */
export function Rows({ label, rows }: { readonly label: string; readonly rows: readonly Row[] }) {
  return (
    <ul className={css['rows']} aria-label={label}>
      {rows.map(({ href, name, about, end }) => (
        <li key={href}>
          <a href={href}>{name}</a>
          {about !== undefined && <span>{about}</span>}
          {end !== undefined && <span className={css['end']}>{end}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Rows and columns. On a narrow screen it moves sideways inside its own frame. */
export function Table({
  caption,
  head,
  rows,
}: {
  readonly caption: string;
  readonly head: readonly string[];
  /** The first cell of a row names it. */
  readonly rows: readonly (readonly string[])[];
}) {
  return (
    // Without a stop here, whoever has no mouse could not move it.
    <div className={css['window']} role="region" aria-label={caption} tabIndex={0}>
      <table className={css['table']}>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {head.map((name) => (
              <th scope="col" key={name}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, ...cells]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              {cells.map((cell, index) => (
                <td key={head[index + 1]}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface Turn {
  readonly href: string;
  readonly text: string;
}

/** The way through a list that is longer than one page. */
export function Pager({
  label,
  where,
  back,
  on,
}: {
  readonly label: string;
  /** Such as "Страница 2 от 7". */
  readonly where: string;
  /** Missing on the first page, as "on" is on the last. */
  readonly back?: Turn;
  readonly on?: Turn;
}) {
  return (
    <nav aria-label={label} className={css['pager']}>
      {back && (
        <a href={back.href} rel="prev">
          {back.text}
        </a>
      )}
      <span>{where}</span>
      {on && (
        <a href={on.href} rel="next">
          {on.text}
        </a>
      )}
    </nav>
  );
}
