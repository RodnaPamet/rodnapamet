import { useId, type ComponentProps, type ReactNode } from 'react';
import css from './Form.module.css';

/** A line to write on, with its name above it. */
export function TextField({
  label,
  hint,
  error,
  ...input
}: Omit<ComponentProps<'input'>, 'className' | 'id'> & {
  readonly label: string;
  readonly hint?: string | undefined;
  /** What is wrong and how to put it right. */
  readonly error?: string | undefined;
}) {
  const id = useId();
  const notes = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div className={css['field']}>
      <label htmlFor={id}>{label}</label>
      <input
        type="text"
        {...input}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={notes || undefined}
      />
      {hint && (
        <p id={`${id}-hint`} className={css['hint']}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className={css['error']}>
          {error}
        </p>
      )}
    </div>
  );
}

/** Fields in one column. While "disabled" nothing in it can be changed or sent. */
export function FormColumn({
  disabled = false,
  children,
  ...form
}: Omit<ComponentProps<'form'>, 'className'> & {
  readonly disabled?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <form {...form} className={css['form']}>
      <fieldset disabled={disabled}>{children}</fieldset>
    </form>
  );
}

/** The red button with the golden edge. */
export function RibbonButton(props: Omit<ComponentProps<'button'>, 'className'>) {
  return <button type="button" {...props} className={css['button']} />;
}

/** A message about what happened, or about what is still to come. */
export function Alert({
  tone = 'note',
  children,
}: {
  readonly tone?: 'note' | 'success' | 'error';
  readonly children: ReactNode;
}) {
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={`${css['alert']} ${css[tone]}`}>
      {children}
    </p>
  );
}
