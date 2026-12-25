import css from './RegionMap.module.css';

export interface NameInList {
  readonly id: string;
  readonly name: string;
  /** Its page, if it has one. */
  readonly href?: string;
  /** How many there are of what the list is about. */
  readonly count?: number;
}

/** Many names in as many columns as there is room for, each of them a link if it has a page. */
export function Names({ names }: { readonly names: readonly NameInList[] }) {
  return (
    <ul className={css['names']}>
      {names.map(({ id, name, href, count }) => (
        <li key={id}>
          {href === undefined ? name : <a href={href}>{name}</a>}
          {count !== undefined && ` (${count})`}
        </li>
      ))}
    </ul>
  );
}
