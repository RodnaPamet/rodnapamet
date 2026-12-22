import type { ReactNode } from 'react';
import css from './Sections.module.css';

/** A strip of cloth across the page, red for main headings and green for smaller ones. */
export function Stripe({
  tone,
  id,
  level = 2,
  children,
}: {
  readonly tone: 'red' | 'green';
  /** Where links to this part of the page lead. */
  readonly id?: string;
  /** 1 for the title of a page. As the first thing on it, it starts below the fixed header. */
  readonly level?: 1 | 2;
  /** The heading. Without one the stripe only divides. */
  readonly children?: ReactNode;
}) {
  const Heading = level === 1 ? 'h1' : 'h2';
  const classes = [css['stripe'], css[tone], level === 1 && css['first']];
  return (
    <div className={classes.filter(Boolean).join(' ')} id={id}>
      {children !== undefined && <Heading className={css['heading']}>{children}</Heading>}
    </div>
  );
}
