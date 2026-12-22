import type { ReactNode } from 'react';
import css from './Footer.module.css';
import type { MenuLink } from './Header.tsx';

export function Footer({
  label,
  links,
  tools,
  children,
}: {
  /** Name of the group of links, read aloud but not shown. */
  readonly label: string;
  readonly links: readonly MenuLink[];
  readonly tools?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <footer className={css['footer']}>
      <nav aria-label={label} className={css['links']}>
        {links.map(({ href, text }) => (
          <a href={href} key={href}>
            {text}
          </a>
        ))}
      </nav>
      {tools}
      <p className={css['note']}>{children}</p>
    </footer>
  );
}
