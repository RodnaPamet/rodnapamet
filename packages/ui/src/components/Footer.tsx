import type { ReactNode } from 'react';
import css from './Footer.module.css';

export function Footer({
  label,
  links,
  tools,
  children,
}: {
  /** Name of the group of links, read aloud but not shown. */
  readonly label: string;
  readonly links: ReactNode;
  readonly tools?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <footer className={css['footer']}>
      <nav aria-label={label} className={css['links']}>
        {links}
      </nav>
      {tools}
      <p className={css['note']}>{children}</p>
    </footer>
  );
}
