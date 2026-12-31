import type { ComponentProps, ReactNode } from 'react';
import css from './Sections.module.css';

/** A column of centred text on the parchment that lies behind the whole page. */
export function Parchment({
  tall = false,
  children,
}: {
  /** Fills the screen even with little text, so that the footer stays at the bottom. */
  readonly tall?: boolean;
  readonly children: ReactNode;
}) {
  return <div className={`${css['column']} ${tall ? css['tall'] : ''}`}>{children}</div>;
}

/** The larger text of the home page. "strong" for the sentences that carry a section. */
export function Lead({
  strong = false,
  ...props
}: Omit<ComponentProps<'p'>, 'className'> & { readonly strong?: boolean }) {
  return <p {...props} className={strong ? css['strong'] : css['lead']} />;
}
