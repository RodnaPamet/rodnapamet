import css from './Slip.module.css';

export interface MenuLink {
  readonly href: string;
  readonly text: string;
}

/** A slip of parchment with the parts of a section, such as those of the members' area. */
export function Slip({
  label,
  links,
  here,
}: {
  readonly label: string;
  readonly links: readonly MenuLink[];
  /** The address of the part that is open now. */
  readonly here?: string;
}) {
  return (
    <nav aria-label={label} className={css['slip']}>
      {links.map(({ href, text }) => (
        <a href={href} key={href} aria-current={href === here ? 'page' : undefined}>
          {text}
        </a>
      ))}
    </nav>
  );
}
