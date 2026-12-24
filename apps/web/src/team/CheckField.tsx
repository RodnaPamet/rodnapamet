'use client';

import { RECOVERY_CHECKS } from '@rodnapamet/domain';
import { SelectField } from '@rodnapamet/ui';
import type { TeamTexts } from './texts.ts';

/** How we know whose an account is. Each of the two people of our team says it for themselves. */
export function CheckField({
  texts,
  error,
}: {
  readonly texts: TeamTexts['checks'];
  readonly error: string | undefined;
}) {
  return (
    <SelectField
      label={texts.title}
      name="check"
      autoComplete="off"
      required
      // Nobody vouches for somebody by leaving a field as it is.
      defaultValue=""
      hint={texts.hint}
      error={error}
    >
      <option value="">{texts.choose}</option>
      {RECOVERY_CHECKS.map((check) => (
        <option key={check} value={check}>
          {texts.ways[check]}
        </option>
      ))}
    </SelectField>
  );
}
