'use client';

import { SelectField, TextField } from '@rodnapamet/ui';
import { useState, type ComponentProps } from 'react';
import { ContactForm } from '../contact/ContactForm.tsx';

/** The answers that somebody chooses from, with their words. */
type Choices = readonly (readonly [value: string, words: string])[];

const FIELDS = ['name', 'email', 'personName', 'details'];

const options = (choices: Choices) =>
  choices.map(([value, words]) => (
    <option key={value} value={value}>
      {words}
    </option>
  ));

/** Asks about personal data. It is a message to us that also says about whom, and what they want. */
export function RequestForm({
  subjects,
  wishes,
  own,
  ...form
}: Omit<ComponentProps<typeof ContactForm>, 'fields' | 'message' | 'children'> & {
  /** The first is about whoever asks. The others need the name of a person. */
  readonly subjects: Choices;
  readonly wishes: Choices;
  readonly own: Readonly<Record<'subject' | 'personName' | 'wish', string>>;
}) {
  const [subject, setSubject] = useState(subjects[0]?.[0]);
  return (
    <ContactForm {...form} fields={FIELDS} message="details">
      {(wrong) => (
        <>
          <SelectField
            label={own.subject}
            name="subject"
            // A browser that fills in an old choice does not tell us, and the name would be missing.
            autoComplete="off"
            value={subject}
            onChange={(event) => {
              setSubject(event.currentTarget.value);
            }}
          >
            {options(subjects)}
          </SelectField>
          {subject !== subjects[0]?.[0] && (
            <TextField
              label={own.personName}
              name="personName"
              autoComplete="off"
              required
              maxLength={form.limits.name}
              error={wrong['personName']}
            />
          )}
          <SelectField label={own.wish} name="wish">
            {options(wishes)}
          </SelectField>
        </>
      )}
    </ContactForm>
  );
}
