'use client';

import type { TakedownWish } from '@rodnapamet/contracts';
import {
  containsEgn,
  EXPLANATION_LENGTH,
  SUSPENSION_CAUSES,
  SUSPENSION_GROUNDS,
} from '@rodnapamet/domain';
import { SelectField, TextArea, TextField } from '@rodnapamet/ui';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/locales.ts';
import { TeamForm } from '../team/TeamForm.tsx';
import { DOWN } from './down/words.ts';
import type { ReviewTexts } from './texts.ts';

const ID = /[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/iu;

/**
 * Nobody sees an item any more once its reasons are written here. What stands in them is what its contributor reads.
 * Without an item it asks for the address of its page.
 */
export function TakeDown({
  path,
  item,
  language,
  texts,
  onDone,
  onStale,
}: {
  readonly path: string;
  readonly item?: string;
  readonly language: Locale;
  readonly texts: ReviewTexts;
  /** What has become of it, in words. */
  readonly onDone: (words: string) => void;
  readonly onStale: () => void;
}) {
  const { takeDown } = DOWN[language];
  const { about, ...words } = { ...takeDown, ...(item === undefined ? {} : takeDown.reasons) };
  return (
    <TeamForm
      path={path}
      fields={['address', 'ground', 'cause', 'explanation']}
      read={(entries) => {
        const text = (name: string) => entries.get(name) as string;
        const about = item ?? ID.exec(text('address'))?.[0].toLowerCase();
        const explanation = text('explanation').trim();
        const wrong = [
          ...(about === undefined ? ['address'] : []),
          ...(explanation.length < EXPLANATION_LENGTH.min || containsEgn(explanation)
            ? ['explanation']
            : []),
        ];
        if (about === undefined || wrong.length > 0) return wrong;
        return {
          item: about,
          ground: text('ground') as TakedownWish['ground'],
          cause: text('cause') as TakedownWish['cause'],
          explanation,
        } satisfies TakedownWish;
      }}
      meant={(name) => (name === 'item' ? 'address' : name)}
      wrongs={takeDown.wrong}
      texts={{ ...texts, ...words }}
      onDone={() => {
        onDone(words.done);
      }}
      onStale={onStale}
    >
      {(wrong) => (
        <>
          <p>{about}</p>
          {item === undefined && (
            <TextField
              label={takeDown.address}
              name="address"
              autoComplete="off"
              required
              hint={takeDown.addressHint}
              error={wrong['address']}
            />
          )}
          <SelectField label={takeDown.ground} name="ground" autoComplete="off">
            {SUSPENSION_GROUNDS.map((ground) => (
              <option key={ground} value={ground}>
                {texts.grounds[ground]}
              </option>
            ))}
          </SelectField>
          <SelectField label={takeDown.cause} name="cause" autoComplete="off">
            {SUSPENSION_CAUSES.map((cause) => (
              <option key={cause} value={cause}>
                {texts.causes[cause]}
              </option>
            ))}
          </SelectField>
          <TextArea
            label={takeDown.explanation}
            name="explanation"
            autoComplete="off"
            required
            rows={6}
            minLength={EXPLANATION_LENGTH.min}
            maxLength={EXPLANATION_LENGTH.max}
            hint={filled(takeDown.explanationHint, { count: String(EXPLANATION_LENGTH.min) })}
            error={wrong['explanation']}
          />
        </>
      )}
    </TeamForm>
  );
}
