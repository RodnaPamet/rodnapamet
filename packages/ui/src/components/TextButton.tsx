import type { ComponentProps } from 'react';
import css from './TextButton.module.css';

/** Looks like a link and does something on this page. */
export function TextButton(props: Omit<ComponentProps<'button'>, 'className'>) {
  return <button type="button" {...props} className={css['button']} />;
}
