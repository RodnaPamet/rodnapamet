import type { ReactNode } from 'react';
import css from './Notice.module.css';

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
