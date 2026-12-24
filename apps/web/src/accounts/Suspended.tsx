import type { Suspension } from '@rodnapamet/contracts';
import { Alert } from '@rodnapamet/ui';
import type { Locale } from '../i18n/routing.ts';
import { withDay } from './day.ts';

export type SuspensionText =
  'until' | 'open' | Suspension['ground'] | Suspension['cause'] | 'objection';

/** That an account is closed for some time, what for, and what its member can do about it. */
export function Suspended({
  suspension: { since, until, ground, cause, explanation },
  language,
  texts,
}: {
  readonly suspension: Suspension;
  readonly language: Locale;
  readonly texts: Readonly<Record<SuspensionText, string>>;
}) {
  const end = until === null ? texts.open : withDay(texts.until, until, language);
  return (
    <>
      <Alert tone="error">{`${end} ${texts[ground]} ${texts[cause]}`}</Alert>
      {explanation.split(/\s*\n\s*/u).map((part, at) => (
        <p key={at}>{part}</p>
      ))}
      <p>{withDay(texts.objection, since, language)}</p>
    </>
  );
}
