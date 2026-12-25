import type { FoundPlace } from '@rodnapamet/contracts';
import {
  FACT_SOURCE_LENGTH,
  HISTORY_LENGTH,
  MISSING_STATUSES,
  type SettlementKind,
} from '@rodnapamet/domain';
import { SelectField, TextArea, TextField } from '@rodnapamet/ui';
import { useState } from 'react';
import type { Locale } from '../i18n/routing.ts';
import type { PickerWords } from '../places/picker-words.ts';
import { PlacePicker } from '../places/PlacePicker.tsx';
import { TeamForm, type TeamFormTexts } from '../team/TeamForm.tsx';
import { FIELDS, wishIn } from './wish.ts';

type Written = 'name' | 'point' | 'history' | 'source';

export interface TellTexts
  extends
    TeamFormTexts,
    Readonly<Record<Written | `${Written}Hint` | 'kind' | 'status' | 'choose', string>> {
  readonly statuses: Readonly<Record<(typeof MISSING_STATUSES)[number], string>>;
  readonly wrong: Readonly<Record<Written | 'near', string>>;
}

/** The smallest first: they are the ones that our list does not have. */
const KINDS = [
  'quarter',
  'hamlet',
  'huts',
  'village',
  'monastery',
  'resort',
  'town',
] as const satisfies readonly SettlementKind[];

/** The picker says "квартал" within a line. Here it stands alone. */
const alone = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** Tells us of a place that has no page yet. */
export function TellForm({
  paths,
  texts,
  words,
  locale,
  onSent,
  onStale,
}: {
  readonly paths: Readonly<Record<'tell' | 'search', string>>;
  readonly texts: TellTexts;
  /** Of the box in which one finds the nearest place. */
  readonly words: PickerWords;
  readonly locale: Locale;
  readonly onSent: () => void;
  readonly onStale: () => void;
}) {
  const [near, setNear] = useState<FoundPlace | null>(null);
  const select = (field: 'kind' | 'status', choices: readonly (readonly [string, string])[]) => (
    <SelectField label={texts[field]} name={field} required>
      <option value="">{texts.choose}</option>
      {choices.map(([value, title]) => (
        <option key={value} value={value}>
          {title}
        </option>
      ))}
    </SelectField>
  );
  return (
    <TeamForm
      path={paths.tell}
      fields={FIELDS}
      read={(entries) => wishIn(entries, near?.id)}
      wrongs={texts.wrong}
      texts={texts}
      onDone={onSent}
      onStale={onStale}
    >
      {(wrong) => (
        <>
          <TextField
            label={texts.name}
            hint={texts.nameHint}
            name="name"
            required
            maxLength={100}
            autoComplete="off"
            error={wrong['name']}
          />
          {select(
            'kind',
            KINDS.map((kind) => [kind, alone(words.kinds[kind])]),
          )}
          {select(
            'status',
            MISSING_STATUSES.map((status) => [status, texts.statuses[status]]),
          )}
          <PlacePicker
            from={paths.search}
            locale={locale}
            words={words}
            name="near"
            error={wrong['near']}
            onPick={setNear}
          />
          <TextField
            label={texts.point}
            hint={texts.pointHint}
            name="point"
            maxLength={60}
            autoComplete="off"
            error={wrong['point']}
          />
          <TextArea
            label={texts.history}
            hint={texts.historyHint}
            name="history"
            rows={8}
            maxLength={HISTORY_LENGTH.max}
            error={wrong['history']}
          />
          <TextField
            label={texts.source}
            hint={texts.sourceHint}
            name="source"
            required
            maxLength={FACT_SOURCE_LENGTH.max}
            autoComplete="off"
            error={wrong['source']}
          />
        </>
      )}
    </TeamForm>
  );
}
