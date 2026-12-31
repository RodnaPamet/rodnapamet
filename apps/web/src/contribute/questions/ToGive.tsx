'use client';

import { writeSlipCode } from '@rodnapamet/domain';
import { FormColumn, Lead, RibbonButton, TextButton } from '@rodnapamet/ui';
import { withDay } from '../../accounts/day.ts';
import { OUR_EMAIL } from '../../contact/our-email.ts';
import { takeFocus } from '../../forms/focus.ts';
import type { Locale } from '../../i18n/routing.ts';
import css from '../Tell.module.css';

export type ToGiveTexts = Readonly<
  Record<'title' | 'how' | 'given' | 'code' | 'where' | 'write' | 'print' | 'ready', string>
>;

/** What somebody without an account takes home: to what they have agreed, and how they take it back. */
export function ToGive({
  code,
  text,
  page,
  texts,
  language,
  onReady,
}: {
  readonly code: string;
  /** To what they have agreed. */
  readonly text: string;
  /** Where the code is typed. */
  readonly page: string;
  readonly texts: ToGiveTexts;
  readonly language: Locale;
  readonly onReady: () => void;
}) {
  return (
    <FormColumn aria-label={texts.title}>
      <h2 ref={takeFocus} tabIndex={-1}>
        {texts.title}
      </h2>
      <p>{texts.how}</p>
      <div className={css['slip']}>
        <Lead>{text}</Lead>
        <p>{withDay(texts.given, new Date().toISOString(), language)}</p>
        <p>
          {texts.code}
          <br />
          <b>{writeSlipCode(code)}</b>
        </p>
        <p>
          {texts.where}
          <br />
          <b>{`${location.host}${page}`}</b>
        </p>
        <p>
          {texts.write}
          <br />
          <b>{OUR_EMAIL}</b>
        </p>
      </div>
      <RibbonButton
        onClick={() => {
          window.print();
        }}
      >
        {texts.print}
      </RibbonButton>
      <TextButton onClick={onReady}>{texts.ready}</TextButton>
    </FormColumn>
  );
}
