import type { CSSProperties } from 'react';
import { SelectField, TextField, useNotes } from './Form.tsx';

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/* At the elements themselves, like those of the facts: two kinds of pages would load a file for these few rules. */
const FIELD: CSSProperties = {
  width: 'min(100%, 300px)',
  minWidth: 0,
  margin: 0,
  padding: 0,
  border: 0,
  textAlign: 'left',
};
const LABEL: CSSProperties = { marginBottom: 6, padding: 0, color: 'var(--rp-colour-ink-soft)' };
const PARTS: CSSProperties = { display: 'grid', gridTemplateColumns: '3fr 7fr 4fr', gap: 14 };

/**
 * A birthday in three parts, as people remember it. In a calendar somebody of 80 would have to turn back a
 * thousand pages, and with numbers alone the day and the month are easily mixed up.
 */
export function BirthdayField({
  name,
  language,
  texts,
  hint,
  error,
}: {
  /** The day has this name, so that whoever looks for the field finds its beginning. */
  readonly name: string;
  readonly language: string;
  readonly texts: Readonly<Record<'label' | 'day' | 'month' | 'year', string>>;
  readonly hint?: string | undefined;
  /** What is wrong and how to put it right. */
  readonly error?: string | undefined;
}) {
  const { describedBy, notes } = useNotes({ hint, error });
  const month = new Intl.DateTimeFormat(language, { month: 'long', timeZone: 'UTC' });
  const digits = { inputMode: 'numeric', pattern: '[0-9]*', required: true } as const;
  return (
    <fieldset style={FIELD} aria-describedby={describedBy}>
      <legend style={LABEL}>{texts.label}</legend>
      <div style={PARTS}>
        <TextField
          {...digits}
          label={texts.day}
          name={name}
          autoComplete="bday-day"
          maxLength={2}
        />
        <SelectField
          label={texts.month}
          name={`${name}.month`}
          autoComplete="bday-month"
          required
          defaultValue=""
        >
          <option value="" />
          {MONTHS.map((number) => (
            <option key={number} value={number}>
              {month.format(Date.UTC(2000, number - 1))}
            </option>
          ))}
        </SelectField>
        <TextField
          {...digits}
          label={texts.year}
          name={`${name}.year`}
          autoComplete="bday-year"
          minLength={4}
          maxLength={4}
        />
      </div>
      {notes}
    </fieldset>
  );
}

/** What stands in such a field, as in "1934-05-24". It may be a day that never was, such as 31 February. */
export function birthdayIn(form: FormData, name: string): string {
  // All three hold text and nothing else.
  const parts = ['.year', '.month', ''].map((part) => form.get(name + part) as string);
  return parts.map((part) => part.padStart(2, '0')).join('-');
}
