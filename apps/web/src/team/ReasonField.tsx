import { ACT_RECORD_YEARS, containsEgn, REASON_LENGTH } from '@rodnapamet/domain';
import { TextArea } from '@rodnapamet/ui';
import { filled } from './texts.ts';

/** What somebody of our team has written there, or nothing if it can not go in the record. */
export function reasonIn(entries: FormData): string | undefined {
  // The field holds text.
  const reason = entries.get('reason') as string;
  return containsEgn(reason) ? undefined : reason;
}

/** Why somebody of our team does something. The whole team can read it, for as long as the hint says. */
export function ReasonField({
  texts,
  wrong,
}: {
  readonly texts: Readonly<Record<'reason' | 'reasonHint', string>>;
  readonly wrong: string | undefined;
}) {
  return (
    <TextArea
      label={texts.reason}
      name="reason"
      autoComplete="off"
      required
      rows={3}
      minLength={REASON_LENGTH.min}
      maxLength={REASON_LENGTH.max}
      hint={filled(texts.reasonHint, { count: REASON_LENGTH.min, years: ACT_RECORD_YEARS })}
      error={wrong}
    />
  );
}
