'use client';

import { DEATH_PROOFS } from '@rodnapamet/domain';
import { SelectField } from '@rodnapamet/ui';
import type { Locale } from '../../i18n/locales.ts';
import { TeamForm } from '../TeamForm.tsx';
import { CONFIRMING } from './words.ts';

const FIELDS = ['knownFrom'];

/** One of us says that somebody has died, and how they know. From then on everybody can read the name. */
export function ConfirmDeath({
  path,
  id,
  more,
  taken,
  language,
  onDone,
  onStale,
}: {
  readonly path: string;
  /** Of this person in this item. */
  readonly id: string;
  /** What the server wants to know besides. */
  readonly more?: object;
  /** Why it is too late, where there can be another reason than the usual ones. */
  readonly taken?: string;
  readonly language: Locale;
  /** What has become of it, in words. */
  readonly onDone: (words: string) => void;
  readonly onStale: () => void;
}) {
  const confirm = CONFIRMING[language];
  return (
    <TeamForm
      path={path.replace('{id}', id)}
      fields={FIELDS}
      read={(entries) => ({ ...more, knownFrom: entries.get('knownFrom') })}
      wrongs={{ knownFrom: confirm.choose }}
      texts={{ ...confirm, taken: taken ?? confirm.taken }}
      onDone={() => {
        onDone(confirm.done);
      }}
      onStale={onStale}
    >
      {(wrong) => (
        <>
          <p>{confirm.how}</p>
          <SelectField
            label={confirm.knownFrom}
            name="knownFrom"
            autoComplete="off"
            required
            // Nobody says by leaving a field as it is that somebody has died.
            defaultValue=""
            error={wrong['knownFrom']}
          >
            <option value="">{confirm.choose}</option>
            {DEATH_PROOFS.map((proof) => (
              <option key={proof} value={proof}>
                {confirm.proofs[proof]}
              </option>
            ))}
          </SelectField>
        </>
      )}
    </TeamForm>
  );
}
