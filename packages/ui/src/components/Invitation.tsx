import type { ReactNode } from 'react';
import css from './Invitation.module.css';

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
