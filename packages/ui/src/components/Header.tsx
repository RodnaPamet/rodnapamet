import type { ReactNode } from 'react';
import css from './Header.module.css';
import { PhoneMenu } from './PhoneMenu.tsx';

/** The red cloth at the top of every page, with the menu on a slip of parchment. */
export function Header({
  home,
  links,
  menuLabel,
  tools,
}: {
  readonly home: { readonly href: string; readonly label: string; readonly mark: string };
  /** The words of the menu: links, and buttons for what happens at once. */
  readonly links: ReactNode;
  /** The word on the button that opens the menu on phones. */
  readonly menuLabel: string;
  /** Switches for language and reading. */
  readonly tools: ReactNode;
}) {
  return (
    <header className={css['header']}>
      <a href={home.href} className={css['mark']} aria-label={home.label}>
        <img src={home.mark} alt="" width={40} height={40} />
      </a>
      <nav className={css['pill']} aria-label={menuLabel}>
        {links}
      </nav>
      <div className={css['tools']}>{tools}</div>
      <PhoneMenu label={menuLabel}>
        <nav aria-label={menuLabel}>{links}</nav>
        <div>{tools}</div>
      </PhoneMenu>
    </header>
  );
}
