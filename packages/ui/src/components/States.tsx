import type { ReactNode } from 'react';
import css from './States.module.css';

/** While something is on its way, a band of embroidery grows. */
export function Loading({ label }: { readonly label: string }) {
  return (
    <div role="status" className={css['loading']}>
      <span className={css['band']} />
      {label}
    </div>
  );
}

/** Where there is nothing yet: not a gap, but an invitation to be the first. */
export function Invitation({
  title,
  children,
  action,
}: {
  readonly title: string;
  readonly children: ReactNode;
  /** What one can do about it, such as a "RibbonLink". */
  readonly action?: ReactNode;
}) {
  return (
    <div className={css['invitation']}>
      <span className={css['star']} />
      <p className={css['title']}>{title}</p>
      <p>{children}</p>
      {action}
    </div>
  );
}

/** Appears at the bottom of the screen after something was done, often with a way to undo it. */
export function Notice({
  children,
  action,
}: {
  /** Nothing when there is no news. The empty place stays, or screen readers would miss the next. */
  readonly children?: ReactNode;
  readonly action?: ReactNode;
}) {
  return (
    <div role="status" className={css['notice']}>
      {children !== undefined && (
        <div>
          {children}
          {action}
        </div>
      )}
    </div>
  );
}
