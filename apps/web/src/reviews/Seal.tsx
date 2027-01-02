'use client';

import type { SealWish } from '@rodnapamet/contracts';
import { containsEgn, EXPLANATION_LENGTH } from '@rodnapamet/domain';
import { Choices, TextArea, TextField } from '@rodnapamet/ui';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/locales.ts';
import { TeamForm } from '../team/TeamForm.tsx';
import { itemIn } from './address.ts';
import { DOWN } from './down/words.ts';
import type { ReviewTexts } from './texts.ts';

/**
 * Takes away at once what may be evidence of a crime against somebody. Nobody can look at it again, also none of us.
 * Without an item it asks for the address of its page.
 */
export function Seal({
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
  const { seal, takeDown } = DOWN[language];
  return (
    <TeamForm
      path={path}
      fields={['address', 'explanation']}
      read={(entries) => {
        const about = item ?? itemIn(entries.get('address') as string);
        const explanation = (entries.get('explanation') as string).trim();
        const isShort = explanation.length < EXPLANATION_LENGTH.min;
        const wrong = [
          ...(about === undefined ? ['address'] : []),
          ...(isShort || containsEgn(explanation) ? ['explanation'] : []),
        ];
        if (about === undefined || wrong.length > 0) return wrong;
        return { item: about, explanation, isSure: true } satisfies SealWish;
      }}
      meant={(name) => (name === 'item' ? 'address' : name)}
      wrongs={takeDown.wrong}
      texts={{ ...texts, ...seal }}
      onDone={() => {
        onDone(seal.done);
      }}
      onStale={onStale}
    >
      {(wrong) => (
        <>
          <p>{seal.about}</p>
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
          <TextArea
            label={seal.explanation}
            name="explanation"
            autoComplete="off"
            required
            rows={4}
            minLength={EXPLANATION_LENGTH.min}
            maxLength={EXPLANATION_LENGTH.max}
            hint={filled(seal.explanationHint, { count: String(EXPLANATION_LENGTH.min) })}
            error={wrong['explanation']}
          />
          <Choices
            question={seal.sure}
            name="isSure"
            several
            required
            options={[{ value: 'yes', text: seal.isSure }]}
          />
        </>
      )}
    </TeamForm>
  );
}
