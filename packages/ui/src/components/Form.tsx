import { useId, type ComponentProps, type ReactNode } from 'react';
import css from './Form.module.css';

interface About {
  readonly label: string;
  readonly hint?: string | undefined;
  /** What is wrong and how to put it right. */
  readonly error?: string | undefined;
}

type Without<Tag extends 'input' | 'textarea' | 'select'> = Omit<
  ComponentProps<Tag>,
  'className' | 'id'
>;

/** What stands below a field, and the names by which the field points screen readers to it. */
export function useNotes({ hint, error }: Omit<About, 'label'>) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  const notes = (
    <>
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
    </>
  );
  return { id, describedBy: describedBy || undefined, notes };
}

/** The name above a field, the notes below it, and what ties them together for screen readers. */
function Field({
  about: { label, hint, error },
  children,
}: {
  readonly about: About;
  readonly children: (ties: {
    readonly id: string;
    readonly 'aria-invalid': true | undefined;
    readonly 'aria-describedby': string | undefined;
  }) => ReactNode;
}) {
  const { id, describedBy, notes } = useNotes({ hint, error });
  return (
    <div className={css['field']}>
      <label htmlFor={id}>{label}</label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
      })}
      {notes}
    </div>
  );
}

/** A line to write on, with its name above it. */
export function TextField({ label, hint, error, ...input }: Without<'input'> & About) {
  return (
    <Field about={{ label, hint, error }}>
      {(ties) => <input type="text" {...input} {...ties} />}
    </Field>
  );
}

/** Room for several lines, such as what somebody remembers. */
export function TextArea({ label, hint, error, ...area }: Without<'textarea'> & About) {
  return (
    <Field about={{ label, hint, error }}>
      {(ties) => <textarea rows={5} {...area} {...ties} />}
    </Field>
  );
}

/** One of many, chosen from a list. The children are its "option" elements. */
export function SelectField({ label, hint, error, ...select }: Without<'select'> & About) {
  return <Field about={{ label, hint, error }}>{(ties) => <select {...select} {...ties} />}</Field>;
}

/** Asks for a file: a photograph, a scanned page, a recording. */
export function FileField({
  label,
  hint,
  error,
  ...input
}: Omit<Without<'input'>, 'type'> & About) {
  return (
    <Field about={{ label, hint, error }}>
      {(ties) => <input {...input} type="file" {...ties} />}
    </Field>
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

/** Looks the same and leads to another page. */
export function RibbonLink(props: Omit<ComponentProps<'a'>, 'className'>) {
  return <a {...props} className={css['button']} />;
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
