'use client';

import type { CoverWish } from '@rodnapamet/contracts';
import { COVER_REASONS, type CoverReason } from '@rodnapamet/domain';
import { Alert, Choices } from '@rodnapamet/ui';
import type { ReactNode } from 'react';
import { filled } from '../../forms/filled.ts';
import type { Locale } from '../../i18n/locales.ts';
import { TeamForm } from '../../team/TeamForm.tsx';
import type { ReviewPaths, ReviewTexts } from '../texts.ts';
import { COVER } from './words.ts';

/** What every part of it needs to know. */
export interface About {
  readonly id: string;
  readonly paths: ReviewPaths;
  readonly language: Locale;
  readonly texts: ReviewTexts;
  /** What has happened, in words. */
  readonly onDone: (words: string) => void;
  readonly onStale: () => void;
}

/** Sends what is newly covered, with the reason that the contributor reads. */
export function CoverForm({
  id,
  paths,
  language,
  texts,
  onDone,
  onStale,
  part,
  unfinished,
  wish,
  children,
}: About & {
  /** What one covers here. */
  readonly part: 'hidden' | 'muted';
  /** What somebody has begun and not finished, in words. Nothing is sent until then. */
  readonly unfinished?: string | undefined;
  readonly wish: Omit<CoverWish, 'reason'>;
  readonly children: ReactNode;
}) {
  const { seen, heard, form } = COVER[language];
  const words = part === 'hidden' ? seen : heard;
  return (
    <TeamForm
      path={filled(paths.covers, { id })}
      fields={[part]}
      read={(entries) => {
        if (wish[part].length === 0 || unfinished !== undefined) return [part];
        return { ...wish, reason: entries.get('reason') as CoverReason } satisfies CoverWish;
      }}
      // The server says which moment of which recording it means.
      meant={(name) => name.split('.')[0] ?? name}
      wrongs={{ [part]: unfinished ?? words.wrong }}
      texts={{ ...texts, ...form, title: words.title, submit: words.submit }}
      onDone={() => {
        onDone(words.done);
      }}
      onStale={onStale}
    >
      {(wrong) => (
        <>
          {children}
          {wrong[part] && <Alert tone="error">{wrong[part]}</Alert>}
          <Choices
            question={form.reason}
            name="reason"
            required
            options={COVER_REASONS.map((value) => ({ value, text: texts.covers[value] }))}
          />
        </>
      )}
    </TeamForm>
  );
}
