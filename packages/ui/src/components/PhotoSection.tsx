import type { ReactNode } from 'react';
import css from './PhotoSection.module.css';

/**
 * A window onto a picture or film that stands still while the page moves over it. It needs no
 * "background-attachment", which phones by Apple do not support.
 */
export function PhotoSection({
  backdrop,
  size = 'normal',
  children,
}: {
  /** The image or film. It fills the screen. */
  readonly backdrop: ReactNode;
  /** "screen" fills most of the first view and leaves the next heading in sight. */
  readonly size?: 'normal' | 'screen';
  readonly children?: ReactNode;
}) {
  return (
    <div className={`${css['window']} ${css[size]}`}>
      <div className={css['backdrop']}>{backdrop}</div>
      {children}
    </div>
  );
}
